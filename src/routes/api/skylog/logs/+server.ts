import type { RequestHandler } from '@sveltejs/kit';
import { resolveAuthenticatedDidWithDetails } from '$lib/server/atprotoService';
import { getSkylogLogs, normalizeGameId } from '$lib/server/skylogLogs';

export const GET: RequestHandler = async ({ url, request, locals }) => {
  const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '30', 10) || 30, 1), 200);
  const gameId = normalizeGameId(url.searchParams.get('gameId'));
  const followingOnly = url.searchParams.get('following') === '1';
  const cursor = url.searchParams.get('cursor');
  const authHeader = request.headers.get('Authorization');
  const actorDid = locals.user?.did || (
    authHeader
      ? (await resolveAuthenticatedDidWithDetails(authHeader, {
          serviceAudiences: [`did:web:${url.hostname}`]
        })).did
      : null
  );
  const result = await getSkylogLogs({
    gameId,
    limit,
    actorDid,
    followingOnly,
    cursor
  });

  if (result.error) {
    return new Response(JSON.stringify({ error: result.error }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  return new Response(JSON.stringify({ logs: result.logs, nextCursor: result.nextCursor }), {
    headers: { 'Content-Type': 'application/json' }
  });
};
