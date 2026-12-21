import { buildAvatarFallback } from '$lib/avatar';
import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
import { blueskyPostUrlFromAtUri, resolveLiveBlueskyPostUrls } from '$lib/atproto/blueskyPostLinks';
import { listDelegatedRepoAuthRecords } from '$lib/server/delegatedRepoAuthStore';
import { listManagedRecords } from '$lib/server/managedRecordStore';
import { resolveAuthenticatedDid } from '$lib/server/atprotoService';
import { queryRows, isPostgresConfigured } from '$lib/server/persistence/postgres';

const MAX_MANAGED_RECORD_SCAN = 250;
const MAX_DELEGATED_REPOS = 20;
const MAX_FOLLOWS_PAGES = 25;

type FollowingIdentities = {
  handles: Set<string>;
  dids: Set<string>;
};

async function loadFollowingIdentitiesFromDatabase(actor: string | null): Promise<FollowingIdentities | null> {
  if (!actor) return null;
  const rows = await queryRows<{ followed_did: string; followed_handle: string | null }>(
    `SELECT followed_did, followed_handle
     FROM follows
     WHERE follower_did = $1`,
    [actor]
  );
  return {
    handles: new Set(rows.map((row) => String(row.followed_handle || '').toLowerCase()).filter(Boolean)),
    dids: new Set(rows.map((row) => String(row.followed_did || '').toLowerCase()).filter(Boolean))
  };
}

export function normalizeGameId(value: unknown) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('igdb-') || raw.startsWith('rawg-')) return raw;
  return `igdb-${raw}`;
}

export function mapLogRecord(input: {
  uri: string;
  cid?: string;
  handle?: string;
  displayName?: string;
  value: Record<string, unknown>;
  livePostUrls?: Map<string, string>;
}) {
  const value = input.value || {};
  const handle = input.handle || 'unknown-user';
  let postUri: string | undefined = undefined;
  if (typeof value.blueskyPostUri === 'string' && value.blueskyPostUri.startsWith('at://')) {
    postUri = input.livePostUrls?.get(value.blueskyPostUri);
  }

  return {
    id: input.uri,
    uri: input.uri,
    cid: input.cid || '',
    user: {
      handle,
      displayName: input.displayName || handle,
      avatar: buildAvatarFallback(input.displayName || handle, handle)
    },
    game: {
      id: String(value.gameId || ''),
      title: String(value.gameTitle || 'Tracked Game'),
      coverUrl: typeof value.gamePoster === 'string' ? value.gamePoster : undefined
    },
    status: String(value.status || 'completed'),
    rating: typeof value.rating === 'number' ? value.rating : undefined,
    review: typeof value.review === 'string'
      ? value.review
      : (typeof value.text === 'string'
        ? value.text
        : (typeof value.body === 'string' ? value.body : '')),
    spoiler: Boolean(value.spoiler),
    hoursPlayed: typeof value.hoursPlayed === 'number' ? value.hoursPlayed : undefined,
    platform: typeof value.platform === 'string' ? value.platform : undefined,
    recommended: typeof value.recommended === 'boolean' ? value.recommended : undefined,
    difficulty: typeof value.difficulty === 'string' ? value.difficulty : undefined,
    replayCount: typeof value.replayCount === 'number' ? value.replayCount : undefined,
    wouldReplay: typeof value.wouldReplay === 'boolean' ? value.wouldReplay : undefined,
    mood: typeof value.mood === 'string' ? value.mood : undefined,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
    postUri,
    likeCount: 0,
    repostCount: 0,
    source: 'skylog_record'
  };
}

export async function fetchFollowingIdentities(actor: string | null): Promise<FollowingIdentities | null> {
  if (!actor) return null;

  try {
    const handles = new Set<string>();
    const dids = new Set<string>();
    let cursor: string | undefined;

    for (let page = 0; page < MAX_FOLLOWS_PAGES; page += 1) {
      const params = new URLSearchParams({
        actor,
        limit: '100'
      });
      if (cursor) params.set('cursor', cursor);

      const followsRes = await fetch(
        `https://public.api.bsky.app/xrpc/app.bsky.graph.getFollows?${params}`,
        {
          headers: {
            Accept: 'application/json'
          }
        }
      );
      if (!followsRes.ok) {
        console.warn('fetchFollowingIdentities failed:', followsRes.status, await followsRes.text().catch(() => ''));
        return page > 0 ? { handles, dids } : null;
      }
      const followsData = await followsRes.json().catch(() => null);
      const follows = Array.isArray(followsData?.follows) ? followsData.follows : [];
      for (const follow of follows) {
        const handle = String(follow?.handle || '').toLowerCase();
        const did = String(follow?.did || '').toLowerCase();
        if (handle) handles.add(handle);
        if (did) dids.add(did);
      }

      cursor = typeof followsData?.cursor === 'string' && followsData.cursor ? followsData.cursor : undefined;
      if (!cursor || follows.length === 0) break;
    }

    return { handles, dids };
  } catch (err) {
    console.warn('fetchFollowingIdentities error:', err);
    return null;
  }
}

export async function fetchDelegatedRepoLogs(gameId: string, limit: number) {
  const delegated = (await listDelegatedRepoAuthRecords())
    .filter((record) => record.status === 'active')
    .slice(0, MAX_DELEGATED_REPOS);

  const responses = await Promise.allSettled(
    delegated.map(async (record) => {
      const accessJwt = String((record.session as any)?.accessJwt || '');
      if (!accessJwt) return [];

      const headers: Record<string, string> = {
        Accept: 'application/json',
        Authorization: `Bearer ${accessJwt}`
      };
      const params = new URLSearchParams({
        repo: record.did,
        collection: SKYLOG_COLLECTIONS.gameLog,
        limit: String(Math.min(limit, 50))
      });
      const res = await fetch(`https://bsky.social/xrpc/com.atproto.repo.listRecords?${params}`, {
        headers
      });
      if (!res.ok) return [];
      const data = await res.json().catch(() => ({}));
      const records = Array.isArray(data.records) ? data.records : [];
      const livePostUrls = await resolveLiveBlueskyPostUrls(
        records.map((item: any) => item?.value?.blueskyPostUri),
        record.handle
      );
      return records
        .filter((item: any) => {
          if (!gameId) return true;
          return normalizeGameId(item?.value?.gameId) === gameId;
        })
        .map((item: any) =>
          mapLogRecord({
            uri: item.uri,
            cid: item.cid,
            handle: record.handle,
            displayName: record.handle,
            value: item.value || {},
            livePostUrls
          })
        );
    })
  );

  return responses.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
}

async function fetchManagedRecordLogs(gameId: string) {
  const records = await listManagedRecords(MAX_MANAGED_RECORD_SCAN);
  const matchingRecords = records
    .filter((record) => record.subjectType === 'game_log' || record.subjectType === 'review')
    .filter((record) => !record.moderationState || record.moderationState === 'active')
    .filter((record) => {
      if (!gameId) return true;
      return normalizeGameId(record.recordValue?.gameId) === gameId;
    });
  const livePostUrls = await resolveLiveBlueskyPostUrls(
    matchingRecords.map((record) => record.recordValue?.blueskyPostUri as string | undefined),
    'unknown-user'
  );
  return matchingRecords
    .map((record) =>
      mapLogRecord({
        uri: record.uri,
        cid: record.cid,
        handle: record.createdByHandle || record.createdByDid,
        displayName: record.createdByHandle || record.createdByDid,
        value: {
          ...(record.recordValue || {}),
          createdAt: (record.recordValue?.createdAt as string | undefined) || record.createdAt
        },
        livePostUrls
      })
    );
}

async function fetchPostgresReviewLogs(gameId: string, limit: number, cursorTime: number) {
  let sql = `
    SELECT
      mr.uri,
      mr.cid,
      mr.repo_did as "repoDid",
      mr.created_by_handle as "createdByHandle",
      mr.record_value as "recordValue",
      mr.created_at as "createdAt",
      gc.title as game_title,
      gc.cover_url as game_poster
    FROM managed_records mr
    LEFT JOIN game_cache gc ON gc.game_id = (
      CASE
        WHEN mr.record_value->>'gameId' LIKE 'igdb-%' OR mr.record_value->>'gameId' LIKE 'rawg-%'
          THEN mr.record_value->>'gameId'
        ELSE 'igdb-' || (mr.record_value->>'gameId')
      END
    )
    WHERE (mr.subject_type = 'review' OR mr.collection = 'social.skylog.review')
      AND (mr.moderation_state IS NULL OR mr.moderation_state = 'active')
      AND mr.deleted_at IS NULL
      AND COALESCE(mr.record_value->>'gameId', '') <> ''
  `;
  const params: any[] = [];
  if (gameId) {
    sql += ` AND (
      CASE
        WHEN mr.record_value->>'gameId' LIKE 'igdb-%' OR mr.record_value->>'gameId' LIKE 'rawg-%'
          THEN mr.record_value->>'gameId'
        ELSE 'igdb-' || (mr.record_value->>'gameId')
      END
    ) = $${params.length + 1}`;
    params.push(gameId);
  }
  if (Number.isFinite(cursorTime)) {
    sql += ` AND mr.created_at < $${params.length + 1}`;
    params.push(new Date(cursorTime));
  }
  sql += ` ORDER BY mr.created_at DESC LIMIT $${params.length + 1}`;
  params.push(limit * 2);

  const rows = await queryRows<any>(sql, params);
  const livePostUrls = new Map<string, string>();
  for (const row of rows) {
    const uri = row.recordValue?.blueskyPostUri;
    if (typeof uri !== 'string') continue;
    const url = blueskyPostUrlFromAtUri(uri, row.createdByHandle || row.repoDid);
    if (url) livePostUrls.set(uri, url);
  }

  return rows.map((row: any) => {
    const value = row.recordValue || {};
    const normalizedGameId = normalizeGameId(value.gameId);
    return mapLogRecord({
      uri: row.uri,
      cid: row.cid || undefined,
      handle: row.createdByHandle || row.repoDid,
      displayName: row.createdByHandle || row.repoDid,
      value: {
        ...value,
        gameId: normalizedGameId || value.gameId,
        gameTitle: row.game_title || value.gameTitle || value.gameName || 'Tracked Game',
        gamePoster: row.game_poster || value.gamePoster || value.coverUrl,
        status: value.status || 'completed',
        review: value.review || value.text || value.body,
        spoiler: value.spoiler || value.spoilerLevel === 'spoiler' || value.spoilerLevel === 'major-spoiler' || value.spoilerLevel === 'ending-spoiler',
        createdAt: value.createdAt || (row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt))
      },
      livePostUrls
    });
  });
}

export async function getSkylogLogs(input: {
  gameId?: string;
  limit?: number;
  actorDid?: string | null;
  followingOnly?: boolean;
  cursor?: string | null;
}) {
  const limit = Math.min(Math.max(input.limit ?? 30, 1), 200);
  const gameId = normalizeGameId(input.gameId);
  const cursorTime = input.cursor ? Date.parse(input.cursor) : NaN;
  const followingIdentities = input.followingOnly
    ? (
        isPostgresConfigured()
          ? await loadFollowingIdentitiesFromDatabase(input.actorDid || null)
          : await fetchFollowingIdentities(input.actorDid || null)
      )
    : null;

  if (input.followingOnly && !followingIdentities) {
    return { error: 'Authentication required for following feed', logs: null as any };
  }

  let managedLogs: any[] = [];

  if (isPostgresConfigured()) {
    let sql = `
      SELECT
        gl.did,
        gl.handle,
        gl.rkey,
        gl.game_id as "gameId",
        gl.status,
        gl.rating,
        gl.review,
        gl.completion_date as "completionDate",
        gl.post_uri as "postUri",
        gl.hours_played as "hoursPlayed",
        gl.platform,
        gl.recommended,
        gl.difficulty,
        gl.replay_count as "replayCount",
        gl.would_replay as "wouldReplay",
        gl.mood,
        gl.created_at as "createdAt",
        gc.title as game_title,
        gc.cover_url as game_poster,
        mr.cid
      FROM game_logs gl
      LEFT JOIN game_cache gc ON gl.game_id = gc.game_id
      JOIN managed_records mr ON mr.repo_did = gl.did AND mr.collection = 'social.skylog.game.log' AND mr.rkey = gl.rkey
      WHERE (mr.moderation_state IS NULL OR mr.moderation_state = 'active')
    `;
    const params: any[] = [];
    if (gameId) {
      sql += ` AND gl.game_id = $${params.length + 1}`;
      params.push(gameId);
    }
    if (Number.isFinite(cursorTime)) {
      sql += ` AND gl.created_at < $${params.length + 1}`;
      params.push(new Date(cursorTime));
    }
    sql += ` ORDER BY gl.created_at DESC LIMIT $${params.length + 1}`;
    params.push(limit * 2);

    try {
      const rows = await queryRows<any>(sql, params);
      managedLogs = rows.map((row: any) => ({
        id: `at://${row.did}/social.skylog.game.log/${row.rkey}`,
        uri: `at://${row.did}/social.skylog.game.log/${row.rkey}`,
        cid: row.cid || '',
        user: {
          handle: row.handle,
          displayName: row.handle,
          avatar: buildAvatarFallback(row.handle, row.handle)
        },
        game: {
          id: row.gameId,
          title: row.game_title || 'Tracked Game',
          coverUrl: row.game_poster || undefined
        },
        status: row.status,
        rating: row.rating ?? undefined,
        review: row.review || '',
        spoiler: false,
        hoursPlayed: row.hoursPlayed ?? undefined,
        platform: row.platform ?? undefined,
        recommended: row.recommended ?? undefined,
        difficulty: row.difficulty ?? undefined,
        replayCount: row.replayCount ?? undefined,
        wouldReplay: row.wouldReplay ?? undefined,
        mood: row.mood ?? undefined,
        createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
        postUri: row.postUri
          ? blueskyPostUrlFromAtUri(row.postUri, row.handle) || row.postUri
          : undefined,
        likeCount: 0,
        repostCount: 0,
        source: 'skylog_record'
      }));
    } catch (err) {
      console.error('Failed to query game logs from database:', err);
    }

    try {
      managedLogs = [...managedLogs, ...(await fetchPostgresReviewLogs(gameId, limit, cursorTime))];
    } catch (err) {
      console.error('Failed to query review records from database:', err);
    }

  } else {
    managedLogs = await fetchManagedRecordLogs(gameId);
  }

  const byId = new Map<string, ReturnType<typeof mapLogRecord>>();
  for (const log of managedLogs) {
    byId.set(log.id, log);
  }

  const logs = Array.from(byId.values())
    .filter((log) => {
      if (!followingIdentities) return true;
      const handle = String(log.user.handle || '').toLowerCase();
      const did = String(log.uri || '').replace('at://', '').split('/')[0].toLowerCase();
      return followingIdentities.handles.has(handle) || followingIdentities.dids.has(did);
    })
    .filter((log) => {
      if (!Number.isFinite(cursorTime)) return true;
      return new Date(log.createdAt).getTime() < cursorTime;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit);

  return {
    logs,
    nextCursor: logs.length === limit ? logs[logs.length - 1]?.createdAt : null,
    error: null as string | null
  };
}
