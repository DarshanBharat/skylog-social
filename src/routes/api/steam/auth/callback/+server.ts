import { redirect, type RequestHandler } from '@sveltejs/kit';
import { auditEvent } from '$lib/server/auditService';

const STEAM_AUTH_STATE_COOKIE = 'steam_auth_state';

function secureCookie(url: URL) {
  return url.protocol === 'https:' || !['localhost', '127.0.0.1', '::1'].includes(url.hostname.toLowerCase());
}

export const GET: RequestHandler = async (event) => {
  const { url, cookies } = event;
  const queryParams = Object.fromEntries(url.searchParams.entries());
  const state = url.searchParams.get('state') || '';
  const expectedState = cookies.get(STEAM_AUTH_STATE_COOKIE) || '';
  cookies.delete(STEAM_AUTH_STATE_COOKIE, { path: '/api/steam/auth' });

  if (!state || !expectedState || state !== expectedState) {
    throw redirect(302, '/games/steam-import?error=Invalid+Steam+auth+state');
  }

  // Confirm OpenID parameters are returned
  if (!queryParams['openid.assoc_handle'] || !queryParams['openid.signed'] || !queryParams['openid.sig']) {
    throw redirect(302, '/games/steam-import?error=Missing+OpenID+parameters+from+Steam');
  }

  try {
    // 1. Verify the signature by POSTing back to Steam OpenID provider
    const verificationParams = new URLSearchParams(queryParams);
    verificationParams.set('openid.mode', 'check_authentication');
    verificationParams.delete('state');

    const verifyRes = await fetch('https://steamcommunity.com/openid/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: verificationParams.toString()
    });

    if (!verifyRes.ok) {
      throw new Error(`Steam OpenID verification failed: ${verifyRes.statusText}`);
    }

    const verifyText = await verifyRes.text();
    const isValid = verifyText.split('\n').some((line) => line.trim() === 'is_valid:true');

    if (!isValid) {
      throw redirect(302, '/games/steam-import?error=Invalid+OpenID+signature+returned+by+Steam');
    }

    // 2. Extract the SteamID64 from claimed_id url
    // Typical format: https://steamcommunity.com/openid/id/76561198034567890
    const claimedId = queryParams['openid.claimed_id'] || '';
    const steamIdMatch = claimedId.match(/\/id\/(\d+)$/);
    if (!steamIdMatch) {
      throw new Error('Failed to resolve SteamID from claimed identity URL');
    }

    const steamId = steamIdMatch[1];
    
    // Store in cookie securely for session usage
    cookies.set('steam_id', steamId, {
      path: '/',
      httpOnly: false, // let client-side check if logged in
      secure: secureCookie(url),
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30 // 30 days
    });

    await auditEvent(event, {
      eventType: 'steam_auth_completed',
      subjectType: 'user',
      subjectId: steamId
    });

    throw redirect(302, '/games/steam-import?success=true');
  } catch (err: any) {
    if (err.status && err.location) {
      throw err; // SvelteKit redirects
    }
    console.error('Steam login callback error:', err);
    throw redirect(302, `/games/steam-import?error=${encodeURIComponent(err.message || String(err))}`);
  }
};
