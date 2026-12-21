import { redirect, type RequestHandler } from '@sveltejs/kit';
import crypto from 'node:crypto';
import { auditEvent } from '$lib/server/auditService';

const STEAM_AUTH_STATE_COOKIE = 'steam_auth_state';

function secureCookie(url: URL) {
  return url.protocol === 'https:' || !['localhost', '127.0.0.1', '::1'].includes(url.hostname.toLowerCase());
}

export const GET: RequestHandler = async (event) => {
  const { url, cookies } = event;
  const origin = url.origin;
  const state = crypto.randomBytes(16).toString('hex');
  const returnTo = `${origin}/api/steam/auth/callback?state=${encodeURIComponent(state)}`;

  cookies.set(STEAM_AUTH_STATE_COOKIE, state, {
    path: '/api/steam/auth',
    httpOnly: true,
    secure: secureCookie(url),
    sameSite: 'lax',
    maxAge: 60 * 10
  });

  const params = new URLSearchParams({
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'checkid_setup',
    'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.return_to': returnTo,
    'openid.realm': origin
  });

  await auditEvent(event, {
    eventType: 'steam_auth_started',
    subjectType: 'user',
    subjectId: 'steam'
  });

  throw redirect(302, `https://steamcommunity.com/openid/login?${params.toString()}`);
};
