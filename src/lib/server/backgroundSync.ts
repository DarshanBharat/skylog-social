import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
import {
  listDelegatedRepoAuthRecords,
  noteDelegatedRepoAuthValidation
} from '$lib/server/delegatedRepoAuthStore';
import { upsertManagedRecord } from '$lib/server/managedRecordStore';
import {
  isPostgresConfigured,
  withPostgresAdvisoryLock,
  withTransaction
} from '$lib/server/persistence/postgres';

const SYNC_LOCK_ID = 1_394_572_011;
const DEFAULT_SYNC_INTERVAL_MS = 5 * 60 * 1_000;
const MAX_REPOS = 20;
const MAX_RECORD_PAGES = 10;
const MAX_FOLLOW_PAGES = 25;

let started = false;

function configuredInterval() {
  const value = Number(process.env.ATPROTO_SYNC_INTERVAL_MS || '');
  return Number.isInteger(value) && value >= 30_000 ? value : DEFAULT_SYNC_INTERVAL_MS;
}

function recordTimestamp(value: Record<string, unknown>, fallback: string) {
  const raw = value.createdAt;
  if (typeof raw !== 'string') return fallback;
  const timestamp = Date.parse(raw);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : fallback;
}

function pdsUrl(origin: string, method: string, params: URLSearchParams) {
  const base = origin.endsWith('/') ? origin : `${origin}/`;
  const url = new URL(`/xrpc/${method}`, base);
  url.search = params.toString();
  return url.toString();
}

async function syncCollection(record: Awaited<ReturnType<typeof listDelegatedRepoAuthRecords>>[number], collection: string) {
  const accessJwt = String((record.session as Record<string, unknown>)?.accessJwt || '');
  let cursor: string | undefined;
  let indexed = 0;

  for (let page = 0; page < MAX_RECORD_PAGES; page += 1) {
    const params = new URLSearchParams({
      repo: record.did,
      collection,
      limit: '100'
    });
    if (cursor) params.set('cursor', cursor);

    const response = await fetch(
      pdsUrl(record.pds || 'https://bsky.social', 'com.atproto.repo.listRecords', params),
      {
        headers: {
          Accept: 'application/json',
          ...(accessJwt ? { Authorization: `Bearer ${accessJwt}` } : {})
        }
      }
    );
    if (!response.ok) {
      throw new Error(`${collection} sync returned ${response.status}`);
    }

    const data = await response.json().catch(() => null);
    const records = Array.isArray(data?.records) ? data.records : [];
    const now = new Date().toISOString();

    for (const item of records) {
      if (typeof item?.uri !== 'string') continue;
      const rkey = item.uri.split('/').pop();
      if (!rkey) continue;
      const value = item.value && typeof item.value === 'object'
        ? (item.value as Record<string, unknown>)
        : {};
      await upsertManagedRecord({
        uri: item.uri,
        cid: typeof item.cid === 'string' ? item.cid : undefined,
        repoDid: record.did,
        collection,
        rkey,
        subjectType: collection === SKYLOG_COLLECTIONS.review ? 'review' : 'game_log',
        createdByDid: record.did,
        createdByHandle: record.handle,
        createdVia: 'skylog',
        recordValue: value,
        moderationState: 'active',
        createdAt: recordTimestamp(value, now),
        updatedAt: now
      });
      indexed += 1;
    }

    cursor = typeof data?.cursor === 'string' && data.cursor ? data.cursor : undefined;
    if (!cursor || records.length === 0) break;
  }

  return indexed;
}

async function syncFollows(record: Awaited<ReturnType<typeof listDelegatedRepoAuthRecords>>[number]) {
  const follows: Array<{
    did: string;
    handle: string;
    displayName: string | null;
    avatar: string | null;
  }> = [];
  let cursor: string | undefined;

  for (let page = 0; page < MAX_FOLLOW_PAGES; page += 1) {
    const params = new URLSearchParams({ actor: record.did, limit: '100' });
    if (cursor) params.set('cursor', cursor);
    const response = await fetch(
      `https://public.api.bsky.app/xrpc/app.bsky.graph.getFollows?${params}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!response.ok) throw new Error(`follow sync returned ${response.status}`);

    const data = await response.json().catch(() => null);
    const pageFollows = Array.isArray(data?.follows) ? data.follows : [];
    for (const follow of pageFollows) {
      if (typeof follow?.did !== 'string' || typeof follow?.handle !== 'string') continue;
      follows.push({
        did: follow.did,
        handle: follow.handle,
        displayName: typeof follow.displayName === 'string' ? follow.displayName : null,
        avatar: typeof follow.avatar === 'string' ? follow.avatar : null
      });
    }

    cursor = typeof data?.cursor === 'string' && data.cursor ? data.cursor : undefined;
    if (!cursor || pageFollows.length === 0) break;
  }

  await withTransaction(async (client) => {
    await client.query('DELETE FROM follows WHERE follower_did = $1', [record.did]);
    if (follows.length === 0) return;
    await client.query(
      `INSERT INTO follows (
         follower_did, followed_did, followed_handle, followed_display_name, followed_avatar
       )
       SELECT $1, item.did, item.handle, item.display_name, item.avatar
       FROM jsonb_to_recordset($2::jsonb) AS item(
         did TEXT,
         handle TEXT,
         display_name TEXT,
         avatar TEXT
       )
       ON CONFLICT (follower_did, followed_did) DO UPDATE SET
         followed_handle = EXCLUDED.followed_handle,
         followed_display_name = EXCLUDED.followed_display_name,
         followed_avatar = EXCLUDED.followed_avatar`,
      [
        record.did,
        JSON.stringify(
          follows.map((follow) => ({
            did: follow.did,
            handle: follow.handle,
            display_name: follow.displayName,
            avatar: follow.avatar
          }))
        )
      ]
    );
  });
}

async function syncRepo(record: Awaited<ReturnType<typeof listDelegatedRepoAuthRecords>>[number]) {
  try {
    const [gameLogs, reviews] = await Promise.all([
      syncCollection(record, SKYLOG_COLLECTIONS.gameLog),
      syncCollection(record, SKYLOG_COLLECTIONS.review)
    ]);
    await syncFollows(record);
    await noteDelegatedRepoAuthValidation(record.did, { ok: true });
    return gameLogs + reviews;
  } catch (error) {
    await noteDelegatedRepoAuthValidation(record.did, {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    }).catch(() => {});
    throw error;
  }
}

export async function runBackgroundSync() {
  if (!isPostgresConfigured()) return;
  const startedAt = performance.now();
  const result = await withPostgresAdvisoryLock(SYNC_LOCK_ID, async () => {
    const repos = (await listDelegatedRepoAuthRecords())
      .filter((record) => record.status === 'active')
      .slice(0, MAX_REPOS);
    const settled = await Promise.allSettled(repos.map((record) => syncRepo(record)));
    const indexed = settled.reduce(
      (total, item) => total + (item.status === 'fulfilled' ? item.value : 0),
      0
    );
    const failed = settled.filter((item) => item.status === 'rejected').length;
    return { repos: repos.length, indexed, failed };
  });

  if (result) {
    console.info('[background-sync]', {
      ...result,
      durationMs: Math.round(performance.now() - startedAt)
    });
  }
}

export function startBackgroundSync() {
  if (started || !isPostgresConfigured()) return;
  if (String(process.env.ATPROTO_SYNC_ENABLED || 'true').toLowerCase() === 'false') return;
  started = true;

  const run = () => {
    void runBackgroundSync().catch((error) => {
      console.error('[background-sync] cycle failed', error);
    });
  };

  const initialTimer = setTimeout(run, 1_000);
  initialTimer.unref();
  const interval = setInterval(run, configuredInterval());
  interval.unref();
}
