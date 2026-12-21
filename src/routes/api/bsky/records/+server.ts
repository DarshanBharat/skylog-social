import type { RequestHandler } from '@sveltejs/kit';

const BLUESKY_PDS_ORIGIN = 'https://bsky.social';

/**
 * Server-side proxy for com.atproto.repo.listRecords
 * - Forwards the client's Authorization JWT to the user's PDS (bsky.social)
 * - Avoids CORS and the 501 "Not Implemented" error from the public AppView
 */
export const GET: RequestHandler = async ({ url, request }) => {
  const repo = url.searchParams.get('repo') ?? '';
  const collection = url.searchParams.get('collection') ?? '';
  const rawLimit = Number(url.searchParams.get('limit') ?? '100');
  const limit = String(Number.isInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 100);
  const cursor = url.searchParams.get('cursor') ?? undefined;

  if (!repo || !collection || repo.length > 512 || collection.length > 256 || (cursor && cursor.length > 512)) {
    return new Response(JSON.stringify({ records: [] }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Forward the auth token from the client if provided
  const authHeader = request.headers.get('Authorization');

  try {
    const params = new URLSearchParams({ repo, collection, limit });
    if (cursor) params.set('cursor', cursor);

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (authHeader) headers['Authorization'] = authHeader;

    const pdsRes = await fetch(
      `${BLUESKY_PDS_ORIGIN}/xrpc/com.atproto.repo.listRecords?${params}`,
      { headers }
    );

    if (!pdsRes.ok) {
      return new Response(JSON.stringify({ records: [] }), {
        status: pdsRes.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const data = await pdsRes.json();
    return new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    console.error('[bsky/records] Failed:', err);
    return new Response(JSON.stringify({ records: [] }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
