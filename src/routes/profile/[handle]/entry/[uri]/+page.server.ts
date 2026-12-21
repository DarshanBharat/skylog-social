import type { PageServerLoad } from './$types';
import { resolveAvatar } from '$lib/avatar';
import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
import { resolveSkylogRecordPostUrl } from '$lib/atproto/blueskyPostLinks';

const SKYLOG_RECORD_COLLECTIONS = new Set<string>([
  SKYLOG_COLLECTIONS.gameLog,
  SKYLOG_COLLECTIONS.review,
  SKYLOG_COLLECTIONS.groupMessage
]);

function parseAtUri(uri: string) {
  if (!uri.startsWith('at://')) return null;
  const [repo, collection, rkey] = uri.replace('at://', '').split('/');
  if (!repo || !collection || !rkey) return null;
  return { repo, collection, rkey };
}

async function fetchJson<T>(url: string, fetcher: typeof fetch): Promise<T | null> {
  try {
    const response = await fetcher(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function skylogRecordToEntry(item: { uri: string; cid?: string; value: any }, profileData: any, handle: string) {
  const val = item.value || {};
  let gameId = String(val.gameId ?? '').trim();
  if (gameId && !gameId.startsWith('igdb-') && !gameId.startsWith('rawg-')) {
    gameId = `igdb-${gameId}`;
  }

  return {
    id: item.uri,
    cid: item.cid || '',
    user: {
      handle,
      displayName: profileData?.displayName || handle,
      avatar: resolveAvatar(profileData?.avatar, profileData?.displayName, handle)
    },
    game: {
      id: gameId || `skylog-${item.cid || item.uri}`,
      title: val.gameTitle || val.title || 'Untitled entry',
      coverUrl: val.gamePoster || val.coverUrl || ''
    },
    status: val.status || 'completed',
    rating: val.rating,
    review: val.review || val.text || '',
    spoiler: val.spoiler || false,
    hoursPlayed: val.hoursPlayed,
    platform: typeof val.platform === 'string' ? val.platform : undefined,
    recommended: val.recommended,
    difficulty: val.difficulty,
    replayCount: val.replayCount,
    wouldReplay: val.wouldReplay,
    mood: val.mood,
    createdAt: val.createdAt || new Date().toISOString(),
    postUri: '',
    likeCount: 0,
    repostCount: 0,
    viewerLike: undefined,
    viewerRepost: undefined
  };
}

function groupMessageToEntry(item: { uri: string; cid?: string; value: any }, profileData: any, handle: string) {
  const val = item.value || {};
  const gameTitle = String(val.gameTitle || val.gameId || 'Game chat message');

  return {
    ...skylogRecordToEntry(item, profileData, handle),
    game: {
      id: String(val.gameId || `message-${item.cid || item.uri}`),
      title: gameTitle,
      coverUrl: val.gamePoster || ''
    },
    status: 'playing',
    rating: undefined,
    review: String(val.text || val.message || ''),
    spoiler: !!val.isSpoiler
  };
}

function recordToEntry(item: { uri: string; cid?: string; value: any }, profileData: any, handle: string) {
  const parsed = parseAtUri(item.uri);
  const type = String(item.value?.$type || parsed?.collection || '');

  if (type === SKYLOG_COLLECTIONS.groupMessage) {
    return groupMessageToEntry(item, profileData, handle);
  }

  return skylogRecordToEntry(item, profileData, handle);
}

export const load: PageServerLoad = async ({ params, fetch }) => {
  const handle = params.handle;
  const targetUri = decodeURIComponent(params.uri);
  const parsed = parseAtUri(targetUri);

  if (!parsed) {
    return {
      initialEntry: null,
      initialProfile: null,
      initialError: 'Entry not found.'
    };
  }

  if (!SKYLOG_RECORD_COLLECTIONS.has(parsed.collection)) {
    return {
      initialEntry: null,
      initialProfile: null,
      initialError: 'Only Skylog records can be opened here.'
    };
  }

  const [profileData, recordData] = await Promise.all([
    fetchJson<any>(
      `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?${new URLSearchParams({ actor: handle })}`,
      fetch
    ),
    fetchJson<any>(
      `https://bsky.social/xrpc/com.atproto.repo.getRecord?${new URLSearchParams({
        repo: parsed.repo,
        collection: parsed.collection,
        rkey: parsed.rkey
      })}`,
      fetch
    )
  ]);

  if (!recordData?.value) {
    return {
      initialEntry: null,
      initialProfile: profileData,
      initialError: 'Entry not found.'
    };
  }

  const initialEntry = recordToEntry(
      {
        uri: recordData.uri || targetUri,
        cid: recordData.cid || '',
        value: recordData.value
      },
      profileData,
      profileData?.handle || handle
    );
  initialEntry.postUri = (await resolveSkylogRecordPostUrl(recordData.value, profileData?.handle || handle, fetch)) || '';

  return {
    initialEntry,
    initialProfile: profileData,
    initialError: ''
  };
};
