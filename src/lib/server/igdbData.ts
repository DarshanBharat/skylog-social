import {
  formatIGDBGame,
  getGamesByIds,
  getGamesByCompany,
  getPopularGames,
  searchGames
} from '$lib/igdb/igdbClient';
import { getOrSetCached } from '$lib/server/cache';

export async function loadPopularGames(limit = 12, filter = 'All Time') {
  const cacheKey = `igdb:popular:formatted:v2:${limit}:${filter}`;
  const rawGames = await getOrSetCached(cacheKey, 3600, () => getPopularGames(limit, filter));
  return rawGames.map((game: any) => formatIGDBGame(game));
}

export async function loadSearchGames(query: string, limit = 10) {
  if (!query.trim()) return [];
  const cacheKey = `igdb:search:formatted:v2:${query}:${limit}`;
  const rawGames = await getOrSetCached(cacheKey, 900, () => searchGames(query, limit));
  return rawGames.map((game: any) => formatIGDBGame(game)).slice(0, limit);
}

export async function loadCompanyGames(
  companyName: string,
  role: 'developer' | 'publisher' | 'company' = 'company',
  limit = 24
) {
  if (!companyName.trim()) return [];
  const cacheKey = `igdb:company:formatted:${companyName}:${role}:${limit}`;
  const rawGames = await getOrSetCached(cacheKey, 3600, () => getGamesByCompany(companyName, role, limit));
  return rawGames.map((game: any) => formatIGDBGame(game));
}

export async function loadGamesByIds(ids: number[]) {
  if (ids.length === 0) return [];
  const cacheKey = `igdb:ids:${ids.join(',')}`;
  const rawGames = await getOrSetCached(cacheKey, 3600, () => getGamesByIds(ids));
  return rawGames.map((game: any) => formatIGDBGame(game));
}
