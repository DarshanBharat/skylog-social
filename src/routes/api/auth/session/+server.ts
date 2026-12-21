import type { RequestHandler } from '@sveltejs/kit';
import { resolveAuthenticatedDidWithDetails } from '$lib/server/atprotoService';
import { HttpError, jsonOk, readJsonBody, toErrorResponse } from '$lib/server/http';
import { clearSessionCookie, setEncryptedSessionCookie } from '$lib/server/sessionCookieService';
import { parseSessionCookiePayload } from '$lib/server/validation';

export const POST: RequestHandler = async ({ request, cookies, url }) => {
  try {
    const { session } = parseSessionCookiePayload(await readJsonBody(request));
    
    const authHeader = request.headers.get('Authorization');
    if (!authHeader) {
      throw new HttpError(401, 'Authentication token is required');
    }

    const sessionProfile = session.profile as Record<string, unknown> | undefined;
    const claimedDid = sessionProfile?.did;
    if (typeof claimedDid !== 'string' || !claimedDid.trim()) {
      throw new HttpError(400, 'Invalid session profile data: missing did');
    }

    const result = await resolveAuthenticatedDidWithDetails(authHeader, {
      serviceAudiences: [`did:web:${url.hostname}`]
    });
    if (!result.did || result.did !== claimedDid) {
      console.warn('[auth/session] Session verification failed', {
        hasAuthHeader: Boolean(authHeader),
        claimedDid,
        authenticatedDid: result.did,
        error: result.error,
        details: result.details
      });
      throw new HttpError(401, `Session verification failed: ${result.error || 'Unknown error'}`, {
        details: result.details || null
      });
    }

    const response = await fetch(`https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(result.did)}`, {
      signal: AbortSignal.timeout(8000), redirect: 'error'
    });
    if (!response.ok) throw new HttpError(502, 'Could not load the verified account profile');
    const profile = await response.json();
    if (profile.did !== result.did || typeof profile.handle !== 'string') {
      throw new HttpError(401, 'Profile does not match the authenticated account');
    }
    setEncryptedSessionCookie(cookies, request.url, { profile });
    return jsonOk({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
};

export const DELETE: RequestHandler = async ({ cookies }) => {
  clearSessionCookie(cookies);
  return jsonOk({ ok: true });
};
