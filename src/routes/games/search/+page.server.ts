import type { PageServerLoad } from './$types';
import { loadPopularGames, loadSearchGames } from '$lib/server/igdbData';

export const load: PageServerLoad = async ({ url }) => {
  const query = url.searchParams.get('q')?.trim() || '';

  if (query) {
    const games = await loadSearchGames(query, 50).catch(() => []);

    return {
      initialGames: games,
      initialBrowseSections: [],
      initialQuery: query
    };
  }

  const [recentGames, allTimeGames] = await Promise.all([
    loadPopularGames(240, 'Recent Releases').catch(() => []),
    loadPopularGames(240, 'All Time').catch(() => [])
  ]);

  return {
    initialGames: recentGames,
    initialRecentGames: recentGames,
    initialAllTimeGames: allTimeGames,
    initialBrowseSections: [],
    initialQuery: ''
  };
};
