import type { RequestHandler } from '@sveltejs/kit';

const BLUESKY_PDS_ORIGIN = 'https://bsky.social';

export const GET: RequestHandler = async ({ url, request }) => {
  const repo = url.searchParams.get('repo') ?? '';
  const collection = url.searchParams.get('collection') ?? '';
  const rkey = url.searchParams.get('rkey') ?? '';
  const cid = url.searchParams.get('cid') ?? undefined;

  if (!repo || !collection || !rkey || repo.length > 512 || collection.length > 256 || rkey.length > 512 || (cid && cid.length > 256)) {
    return new Response(JSON.stringify({ error: 'repo, collection, and rkey are required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const authHeader = request.headers.get('Authorization');

  try {
    const params = new URLSearchParams({ repo, collection, rkey });
    if (cid) params.set('cid', cid);

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (authHeader) headers.Authorization = authHeader;

    const pdsRes = await fetch(`${BLUESKY_PDS_ORIGIN}/xrpc/com.atproto.repo.getRecord?${params}`, { headers });
    const bodyText = await pdsRes.text();

    return new Response(bodyText, {
      status: pdsRes.status,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    console.error('[bsky/record] Failed:', err);
    return new Response(JSON.stringify({ error: 'Failed to load record' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
