import { dev } from '$app/environment';
import type { PageServerLoad } from './$types';
import { loadPopularGames } from '$lib/server/igdbData';
import { getSkylogLogs } from '$lib/server/skylogLogs';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
  if (!dev && !locals.user) {
    setHeaders({ 'cache-control': 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400' });
  }
  const [popularGames, globalFeed] = await Promise.all([
    loadPopularGames(12, 'Recent Releases').catch(() => []),
    getSkylogLogs({ limit: 30, actorDid: locals.user?.did })
      .catch(() => ({ logs: [], nextCursor: null, error: null }))
  ]);

  return {
    initialFeedPosts: globalFeed.logs ?? [],
    initialFeedNextCursor: globalFeed.nextCursor ?? null,
    initialPopularGames: popularGames
  };
};
