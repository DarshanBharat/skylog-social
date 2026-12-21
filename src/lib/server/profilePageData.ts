import { resolveAvatar } from '$lib/avatar';
import { SKYLOG_COLLECTIONS, SKYLOG_RECORD_KEYS } from '$lib/atproto/collections';
import { resolveLiveBlueskyPostUrls } from '$lib/atproto/blueskyPostLinks';
import type { SocialsRecord } from '$lib/atproto/socials.svelte';
import { loadGamesByIds } from '$lib/server/igdbData';

import { getOrSetCached } from '$lib/server/cache';

async function fetchJson<T>(url: string, fetcher: typeof fetch): Promise<T | null> {
  try {
    const response = await fetcher(url);
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function mapSkylogGameLogs(
  records: any[],
  profile: any,
  handle: string,
  livePostUrls: Map<string, string>
) {
  return records
    .map((item: any) => {
      const value = item.value || {};
      const tags = Array.isArray(value.tags) ? value.tags : [];
      let gameId = String(value.gameId ?? '').trim();
      if (gameId && !gameId.startsWith('igdb-') && !gameId.startsWith('rawg-')) {
        gameId = `igdb-${gameId}`;
      }

      const platform = typeof value.platform === 'string' ? value.platform : undefined;
      const isSteamImport =
        tags.includes('import:steam') || platform?.trim().toLowerCase() === 'steam';

      return {
        id: item.uri,
        cid: item.cid || '',
        user: {
          handle,
          displayName: profile.displayName || handle,
          avatar: resolveAvatar(profile.avatar, profile.displayName, handle)
        },
        game: {
          id: gameId,
          title: value.gameTitle,
          coverUrl: value.gamePoster
        },
        status: value.status,
        rating: value.rating,
        review: value.review || '',
        spoiler: value.spoiler || false,
        hoursPlayed: value.hoursPlayed,
        platform,
        startDate: value.startDate,
        endDate: value.endDate,
        completionDate: value.completionDate,
        recommended: value.recommended,
        difficulty: value.difficulty,
        replayCount: value.replayCount,
        wouldReplay: value.wouldReplay,
        mood: value.mood,
        tags,
        isImported: isSteamImport,
        importSource: isSteamImport ? 'Steam' : undefined,
        createdAt: value.createdAt || new Date().toISOString(),
        postUri: typeof value.blueskyPostUri === 'string' ? livePostUrls.get(value.blueskyPostUri) : undefined,
        blueskyPostUri: value.blueskyPostUri,
        blueskyPostCid: value.blueskyPostCid,
        blueskyReplyUri: value.blueskyReplyUri,
        blueskyReplyCid: value.blueskyReplyCid,
        repostCount: 0,
        likeCount: 0,
        viewerLike: undefined,
        viewerRepost: undefined,
        isCustomRecord: true
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function loadProfilePageData(handleOrDid: string, fetcher: typeof fetch) {
  const profileData = await getOrSetCached(`bsky:profile:${handleOrDid}`, 300, async () => {
    return fetchJson<any>(
      `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?${new URLSearchParams({ actor: handleOrDid })}`,
      fetch
    );
  });

  if (!profileData) {
    return {
      handle: handleOrDid,
      hasInitialProfileBootstrap: false,
      initialProfile: null,
      initialUserLogs: [],
      initialSocials: {},
      initialResolvedGamesMetadata: []
    };
  }

  const did = profileData.did;
  const currentHandle = profileData.handle;

  const [repoLogsData, socialsData] = await Promise.all([
    fetchJson<any>(
      `https://bsky.social/xrpc/com.atproto.repo.listRecords?${new URLSearchParams({
        repo: did,
        collection: SKYLOG_COLLECTIONS.gameLog,
        limit: '100'
      })}`,
      fetcher
    ),
    fetchJson<any>(
      `https://bsky.social/xrpc/com.atproto.repo.getRecord?${new URLSearchParams({
        repo: did,
        collection: SKYLOG_COLLECTIONS.profileSocials,
        rkey: SKYLOG_RECORD_KEYS.self
      })}`,
      fetcher
    )
  ]);

  const socialsValue = socialsData?.value || {};
  const initialSocials: SocialsRecord = {
    discord: socialsValue.discord || '',
    psn: socialsValue.psn || '',
    xbox: socialsValue.xbox || '',
    steam: socialsValue.steam || '',
    nintendo: socialsValue.nintendo || '',
    epic: socialsValue.epic || '',
    riot: socialsValue.riot || '',
    battleNet: socialsValue.battleNet || ''
  };

  const customLogs = Array.isArray(repoLogsData?.records) ? repoLogsData.records : [];
  const uniqueIgdbIds: number[] = Array.from(
    new Set<number>(
      customLogs
        .map((item: any): string => String(item?.value?.gameId || '').trim())
        .map((id: string): string => (id.startsWith('igdb-') ? id.replace('igdb-', '') : (id.startsWith('rawg-') ? '' : id)))
        .map((id: string): number => Number.parseInt(id, 10))
        .filter((id: number): id is number => Number.isFinite(id))
    )
  ).slice(0, 50);

  const [livePostUrls, initialResolvedGamesMetadata] = await Promise.all([
    resolveLiveBlueskyPostUrls(
      customLogs.map((item: any) => item?.value?.blueskyPostUri),
      currentHandle,
      fetcher
    ),
    loadGamesByIds(uniqueIgdbIds).catch(() => [])
  ]);
  const initialUserLogs = mapSkylogGameLogs(customLogs, profileData, currentHandle, livePostUrls);

  return {
    handle: currentHandle,
    hasInitialProfileBootstrap: true,
    initialProfile: profileData,
    initialUserLogs,
    initialSocials,
    initialResolvedGamesMetadata
  };
}
