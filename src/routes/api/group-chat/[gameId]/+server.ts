import type { RequestHandler } from '@sveltejs/kit';
import { resolveAuthenticatedDid } from '$lib/server/atprotoService';
import { listMessagesForGame, storeModeratedGroupMessage } from '$lib/server/groupChatService';
import { HttpError, jsonOk, readJsonBody, toErrorResponse } from '$lib/server/http';
import { parseGroupChatMessagePayload } from '$lib/server/validation';

export const GET: RequestHandler = async ({ params, url }) => {
  if (!params.gameId || params.gameId.length > 200) return new Response(JSON.stringify({ error: 'Invalid game id' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '50', 10) || 50, 1), 100);
  return jsonOk(await listMessagesForGame(params.gameId || '', {
    limit,
    cursor: url.searchParams.get('cursor')
  }));
};

export const POST: RequestHandler = async ({ params, request, locals, url }) => {
  try {
    if (!params.gameId || params.gameId.length > 200) throw new HttpError(400, 'Invalid game id');
    const authHeader = request.headers.get('Authorization');
    const authenticatedDid = (locals.user?.authenticated === true ? locals.user.did : null) ||
      await resolveAuthenticatedDid(authHeader, { serviceAudiences: [`did:web:${url.hostname}`] });
    if (!authenticatedDid) {
      throw new HttpError(401, 'Authentication required to post a message');
    }

    const message = parseGroupChatMessagePayload(await readJsonBody(request));
    if (message.did && message.did !== authenticatedDid) {
      throw new HttpError(403, 'Forbidden: Stated DID does not match authenticated user DID');
    }

    // Force sender DID to match the verified authenticated user DID
    message.did = authenticatedDid;
    message.raw.handle = locals.user?.did === authenticatedDid ? locals.user.handle : authenticatedDid;
    message.raw.username = locals.user?.did === authenticatedDid ? locals.user.displayName || locals.user.handle : authenticatedDid;
    message.raw.avatar = locals.user?.did === authenticatedDid ? locals.user.avatar : undefined;

    return jsonOk(
      await storeModeratedGroupMessage(
        params.gameId || '',
        message
      )
    );
  } catch (error) {
    return toErrorResponse(error);
  }
};
