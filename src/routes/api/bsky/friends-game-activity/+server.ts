import type { RequestHandler } from '@sveltejs/kit';
import { queryRows, withTransaction, isPostgresConfigured } from '$lib/server/persistence/postgres';
import { resolveAuthenticatedDid } from '$lib/server/atprotoService';
import { getOrSetCached } from '$lib/server/cache';

type FriendProfile = {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
};

async function fetchJson(url: string, headers: Record<string, string>) {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`Request failed: ${res.status}`);
  }
  return res.json();
}

export const GET: RequestHandler = async ({ url, request, locals }) => {
  const gameId = url.searchParams.get('gameId')?.trim();
  const authHeader = request.headers.get('Authorization');
  const followsLimit = Math.min(parseInt(url.searchParams.get('followsLimit') ?? '40', 10) || 40, 75);

  if (!gameId) {
    return new Response(JSON.stringify({ logs: [] }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  if (!isPostgresConfigured()) {
    return new Response(JSON.stringify({ logs: [] }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const actor = (locals.user?.authenticated ? locals.user.did : null) ||
      await resolveAuthenticatedDid(authHeader, { serviceAudiences: [`did:web:${url.hostname}`] });
    if (!actor) {
      return new Response(JSON.stringify({ logs: [] }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    await getOrSetCached(`follows:synced:${actor}`, 900, async () => {
      try {
        const followsData = await fetchJson(
          `https://public.api.bsky.app/xrpc/app.bsky.graph.getFollows?${new URLSearchParams({
            actor,
            limit: String(followsLimit)
          })}`,
          {
            Accept: 'application/json'
          }
        );

        const follows: FriendProfile[] = Array.isArray(followsData?.follows)
          ? followsData.follows.map((follow: any) => ({
              did: follow.did,
              handle: follow.handle,
              displayName: follow.displayName,
              avatar: follow.avatar
            }))
          : [];

        // Sync follows list to database
        await withTransaction(async (client) => {
          await client.query('DELETE FROM follows WHERE follower_did = $1', [actor]);
          for (const follow of follows) {
            await client.query(`
              INSERT INTO follows (follower_did, followed_did, followed_handle, followed_display_name, followed_avatar)
              VALUES ($1, $2, $3, $4, $5)
              ON CONFLICT (follower_did, followed_did) DO UPDATE SET
                followed_handle = EXCLUDED.followed_handle,
                followed_display_name = EXCLUDED.followed_display_name,
                followed_avatar = EXCLUDED.followed_avatar
            `, [
              actor,
              follow.did,
              follow.handle,
              follow.displayName || follow.handle,
              follow.avatar || null
            ]);
          }
        });
        return true;
      } catch (syncErr) {
        console.warn('[bsky/friends-game-activity] Follows sync non-blocking error:', syncErr);
        return false;
      }
    });

    // Query logs of follows for the specified gameId
    const rows = await queryRows<any>(`
      SELECT
        gl.did,
        f.followed_handle as handle,
        f.followed_display_name as "displayName",
        f.followed_avatar as avatar,
        gl.rkey,
        gl.status,
        gl.rating,
        gl.review,
        gl.hours_played as "hoursPlayed",
        gl.platform,
        gl.recommended,
        gl.difficulty,
        gl.replay_count as "replayCount",
        gl.would_replay as "wouldReplay",
        gl.mood,
        gl.completion_date as "completionDate",
        gl.created_at as "createdAt",
        gc.title as game_title,
        gc.cover_url as game_poster
      FROM game_logs gl
      JOIN game_cache gc ON gl.game_id = gc.game_id
      JOIN follows f ON gl.did = f.followed_did AND f.follower_did = $1
      WHERE gl.game_id = $2
      ORDER BY gl.created_at DESC
    `, [actor, gameId]);

    const logs = rows.map((row: any) => ({
      id: `at://${row.did}/social.skylog.game.log/${row.rkey}`,
      cid: '',
      user: {
        handle: row.handle,
        displayName: row.displayName || row.handle,
        avatar: row.avatar || undefined
      },
      game: {
        id: gameId,
        title: row.game_title,
        coverUrl: row.game_poster || undefined
      },
      status: row.status,
      rating: row.rating ?? undefined,
      review: row.review ?? undefined,
      hoursPlayed: row.hoursPlayed ?? undefined,
      platform: row.platform ?? undefined,
      recommended: row.recommended ?? undefined,
      difficulty: row.difficulty ?? undefined,
      replayCount: row.replayCount ?? undefined,
      wouldReplay: row.wouldReplay ?? undefined,
      mood: row.mood ?? undefined,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt)
    }));

    return new Response(JSON.stringify({ logs }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    console.error('[bsky/friends-game-activity] Failed:', err);
    return new Response(JSON.stringify({ logs: [] }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
