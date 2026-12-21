import { dev } from '$app/environment';
import type { Handle } from '@sveltejs/kit';
import { decrypt } from '$lib/server/crypto';
import { readSessionProfile } from '$lib/server/sessionCookieService';
import { assertProductionConfig } from '$lib/server/productionConfig';
import { rateLimit } from '$lib/server/rateLimiter';
import { startBackgroundSync } from '$lib/server/backgroundSync';
import { getPostgresPoolStats } from '$lib/server/persistence/postgres';
import {
  formatServerTiming,
  metricsForLog,
  runWithRequestMetrics,
  type RequestMetrics
} from '$lib/server/requestMetrics';

const COOKIE_NAME = 'skylog_session';
const WRITE_METHODS = new Set(['POST', 'PUT', 'DELETE', 'PATCH']);
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  'Cross-Origin-Opener-Policy': 'same-origin'
};

if (!dev || String(process.env.ATPROTO_SYNC_IN_DEVELOPMENT || '').toLowerCase() === 'true') {
  startBackgroundSync();
}

function isWriteMethod(method: string) {
  return WRITE_METHODS.has(method);
}

export const handle: Handle = async ({ event, resolve }) => {
  const startedAt = performance.now();
  // 1. Force HTTPS redirect in production
  if (!dev) {
    assertProductionConfig();
    const xForwardedProto = event.request.headers.get('x-forwarded-proto');
    const isHttp = xForwardedProto
      ? xForwardedProto.split(',')[0]?.trim().toLowerCase() === 'http'
      : event.url.protocol === 'http:';
    if (isHttp) {
      const secureUrl = new URL(event.url.href);
      secureUrl.protocol = 'https:';
      return new Response(null, {
        status: 301,
        headers: {
          Location: secureUrl.toString()
        }
      });
    }
  }

  const sessionCookie = event.cookies.get(COOKIE_NAME);

  // 2. CSRF Protection for cookie-authenticated write actions (POST, PUT, DELETE, PATCH)
  // A header alone cannot bypass CSRF: several routes also fall back to cookie auth.
  if (
    sessionCookie &&
    isWriteMethod(event.request.method)
  ) {
    const origin = event.request.headers.get('origin');
    const fetchSite = event.request.headers.get('sec-fetch-site');
    let originMismatch = false;

    if (origin) {
      try {
        originMismatch = new URL(origin).origin !== event.url.origin;
      } catch {
        originMismatch = true;
      }
    }

    if (originMismatch || fetchSite === 'cross-site') {
      return new Response('Forbidden (CSRF check failed)', { status: 403 });
    }
  }

  // 3. Rate Limiting for write endpoints
  const path = event.url.pathname;
  const method = event.request.method;
  
  let clientIp = '127.0.0.1';
  try {
    clientIp = event.getClientAddress() || '127.0.0.1';
  } catch {
    // getClientAddress can throw if not behind a reverse proxy or misconfigured locally
  }

  if (isWriteMethod(method) || path === '/api/proxy/image' || path.startsWith('/api/bsky/proxy/')) {
    let limitConfig = null;
    let limitKey = '';

    if (path === '/api/auth/session') {
      limitConfig = { max: 20, windowMs: 60000 };
      limitKey = 'auth_session';
    } else if (path === '/api/auth/delegated-session') {
      limitConfig = { max: 20, windowMs: 60000 };
      limitKey = 'delegated_session';
    } else if (path.startsWith('/api/group-chat/')) {
      limitConfig = { max: 30, windowMs: 60000 };
      limitKey = 'group_chat';
    } else if (path === '/api/lobbies') {
      limitConfig = { max: 15, windowMs: 60000 };
      limitKey = 'lobbies';
    } else if (path === '/api/reports') {
      limitConfig = { max: 10, windowMs: 60000 };
      limitKey = 'reports';
    } else if (path.startsWith('/api/admin/') || path.startsWith('/api/moderation/')) {
      limitConfig = { max: 30, windowMs: 60000 };
      limitKey = 'admin_actions';
    } else if (path.startsWith('/api/bsky/proxy/')) {
      limitConfig = { max: 60, windowMs: 60000 };
      limitKey = 'bsky_proxy';
    } else if (path === '/api/proxy/image') {
      limitConfig = { max: 120, windowMs: 60000 };
      limitKey = 'image_proxy';
    } else if (path === '/api/csp-report') {
      limitConfig = { max: 30, windowMs: 60000 };
      limitKey = 'csp_report';
    }

    if (limitConfig && limitKey) {
      const result = rateLimit(clientIp, limitKey, limitConfig);
      if (!result.allowed) {
        return new Response(JSON.stringify({ error: 'Too many requests. Please try again later.' }), {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': Math.ceil((result.reset - Date.now()) / 1000).toString()
          }
        });
      }
    }
  }

  if (sessionCookie) {
    try {
      const decrypted = decrypt(sessionCookie);
      const session = JSON.parse(decrypted);
      event.locals.user = readSessionProfile(session);
    } catch {
      event.locals.user = null;
    }
  } else {
    event.locals.user = null;
  }

  let requestMetrics: RequestMetrics = new Map();
  const response = await runWithRequestMetrics(async (metrics) => {
    requestMetrics = metrics;
    return resolve(event);
  });

  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(name, value);
  }

  // 4. Set HSTS header on all responses in production
  if (!dev) {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }

  const durationMs = Math.round(performance.now() - startedAt);
  response.headers.set(
    'Server-Timing',
    [`app;dur=${durationMs}`, ...formatServerTiming(requestMetrics)].join(', ')
  );
  if (durationMs > 1000 || response.status >= 500) {
    console.warn('[request]', {
      method,
      path,
      status: response.status,
      durationMs,
      stages: metricsForLog(requestMetrics),
      postgresPool: getPostgresPoolStats()
    });
  }

  return response;
};
