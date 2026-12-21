import { dev } from '$app/environment';
import { encrypt } from '$lib/server/crypto';
import { sanitizeWebUrl } from '$lib/urlSecurity';

export const SESSION_COOKIE_NAME = 'skylog_session';
const SESSION_LIFETIME_MS = 90 * 24 * 60 * 60 * 1000;

export function readSessionProfile(value: unknown): App.Locals['user'] {
  const session = value as { expiresAt?: unknown; savedAt?: unknown; profile?: App.Locals['user'] } | null;
  const expiresAt = typeof session?.expiresAt === 'number'
    ? session.expiresAt
    : typeof session?.savedAt === 'number' ? session.savedAt + SESSION_LIFETIME_MS : 0;
  if (!session || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;
  const profile = session.profile;
  if (!profile || profile.authenticated !== true || typeof profile.did !== 'string' || !profile.did.startsWith('did:') || typeof profile.handle !== 'string') return null;
  return profile;
}

function shouldUseSecureCookie(requestUrl: string) {
  if (!dev) return true;

  try {
    const url = new URL(requestUrl);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' || !['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);
  } catch {
    return true;
  }
}

export function setEncryptedSessionCookie(
  cookies: {
    set: (
      name: string,
      value: string,
      options: {
        path: string;
        httpOnly: boolean;
        secure: boolean;
        sameSite: 'lax';
        maxAge: number;
      }
    ) => void;
  },
  requestUrl: string,
  sessionData: Record<string, unknown>
) {
  const raw = sessionData.profile as Record<string, unknown>;
  const encryptedSession = encrypt(JSON.stringify({
    expiresAt: Date.now() + SESSION_LIFETIME_MS,
    profile: {
      did: raw.did,
      handle: String(raw.handle || '').slice(0, 253),
      displayName: String(raw.displayName || '').slice(0, 128),
      avatar: sanitizeWebUrl(typeof raw.avatar === 'string' && raw.avatar.length <= 1024 ? raw.avatar : undefined, { protocols: ['https:'] }),
      authenticated: true
    }
  }));
  cookies.set(SESSION_COOKIE_NAME, encryptedSession, {
    path: '/',
    httpOnly: true,
    secure: shouldUseSecureCookie(requestUrl),
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 90
  });
}

export function clearSessionCookie(cookies: { delete: (name: string, options: { path: string }) => void }) {
  cookies.delete(SESSION_COOKIE_NAME, { path: '/' });
}
