import { env } from '$env/dynamic/private';
import type { Game } from './types';
import { measureRequestStage } from '$lib/server/requestMetrics';

export const CLIENT_ID = env.IGDB_CLIENT_ID;
export const CLIENT_SECRET = env.IGDB_CLIENT_SECRET;

// Optionally paste an already-obtained OAuth token here to avoid runtime exchange.
// If non-empty, this token will be used directly.
export const HARDCODED_ACCESS_TOKEN = ''

let accessToken = ''
let tokenExpiresAt = 0

async function ensureToken() {
  if (HARDCODED_ACCESS_TOKEN) {
    accessToken = HARDCODED_ACCESS_TOKEN
    tokenExpiresAt = Date.now() + 1000 * 60 * 60 * 24 * 365 // 1 year
    return
  }
  if (accessToken && Date.now() < tokenExpiresAt) return
  const url = `https://id.twitch.tv/oauth2/token?client_id=${CLIENT_ID}&client_secret=${CLIENT_SECRET}&grant_type=client_credentials`
  const res = await measureRequestStage('upstream.twitch', () => fetch(url, { method: 'POST' }))
  if (!res.ok) throw new Error(`Twitch token request failed: ${res.status} ${res.statusText}`)
  const data = await res.json()
  accessToken = data.access_token
  // subtract small buffer so we refresh slightly early
  tokenExpiresAt = Date.now() + (data.expires_in - 60) * 1000
}

async function postToIGDB(endpoint: string, body: string, retried = false): Promise<any> {
  await ensureToken()
  const url = `https://api.igdb.com/v4/${endpoint}`
  const headers: Record<string, string> = {
    'Client-ID': CLIENT_ID,
    'Authorization': `Bearer ${accessToken}`,
    'Accept': 'application/json',
    'Content-Type': 'text/plain'
  }

  const res = await measureRequestStage('upstream.igdb', () =>
    fetch(url, { method: 'POST', headers, body })
  )

  if (res.status === 401 && !retried) {
    console.warn('IGDB query returned 401. Token might be expired. Resetting cached token and retrying...');
    accessToken = ''
    tokenExpiresAt = 0
    return postToIGDB(endpoint, body, true)
  }

  if (!res.ok) throw new Error(`IGDB request failed: ${res.status} ${res.statusText}`)
  return res.json()
}

import { getOrSetCached } from '$lib/server/cache';

export async function searchGames(name: string, limit = 10) {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return [];
  const escapedName = name.replace(/"/g, '\\"');
  const query = `search "${escapedName}"; fields id,name,slug,summary,cover.url,screenshots.url,first_release_date,genres.name,platforms.name,rating,aggregated_rating,external_games.external_game_source,external_games.uid; where parent_game = null & version_parent = null; limit ${limit};`;
  return getOrSetCached(`igdb:search:v3:${normalized}:${limit}`, 300, () => postToIGDB('games', query));
}

export async function getGameById(id: number) {
  const query = `fields id,name,slug,summary,cover.url,screenshots.url,artworks.url,first_release_date,genres.name,platforms.name,rating,aggregated_rating,external_games.external_game_source,external_games.uid,videos.name,videos.video_id,involved_companies.developer,involved_companies.publisher,involved_companies.company.name,involved_companies.company.logo.url,collections.name,collections.games.name,collections.games.slug,collections.games.cover.url,dlcs.name,dlcs.slug,dlcs.cover.url,expansions.name,expansions.slug,expansions.cover.url,similar_games.name,similar_games.slug,similar_games.cover.url,similar_games.rating,similar_games.aggregated_rating,similar_games.first_release_date; where id = ${id};`;
  return getOrSetCached(`igdb:game:id:${id}`, 900, () => postToIGDB('games', query));
}

export async function getGameBySlug(slug: string) {
  const normalized = slug.trim().toLowerCase();
  const escapedSlug = slug.replace(/"/g, '\\"');
  const query = `fields id,name,slug,summary,cover.url,screenshots.url,artworks.url,first_release_date,genres.name,platforms.name,rating,aggregated_rating,external_games.external_game_source,external_games.uid,videos.name,videos.video_id,involved_companies.developer,involved_companies.publisher,involved_companies.company.name,involved_companies.company.logo.url,collections.name,collections.games.name,collections.games.slug,collections.games.cover.url,dlcs.name,dlcs.slug,dlcs.cover.url,expansions.name,expansions.slug,expansions.cover.url,similar_games.name,similar_games.slug,similar_games.cover.url,similar_games.rating,similar_games.aggregated_rating,similar_games.first_release_date; where slug = "${escapedSlug}"; limit 1;`;
  return getOrSetCached(`igdb:game:slug:${normalized}`, 900, () => postToIGDB('games', query));
}

export async function getPopularGames(limit = 10, filter = 'All Time') {
  return getOrSetCached(`igdb:popular:v2:${filter}:${limit}`, 600, async () => {
    // Round time to 5-minute boundaries to maximize query stability
    const now = Math.floor(Date.now() / (5 * 60 * 1000)) * (5 * 60);
    let timeConstraint = '';

    if (filter === 'Recent Releases') {
      const ninetyDaysAgo = now - 90 * 24 * 60 * 60;
      timeConstraint = `& first_release_date >= ${ninetyDaysAgo} & first_release_date <= ${now}`;
    } else if (filter === 'This Month') {
      const thirtyDaysAgo = now - 30 * 24 * 60 * 60;
      timeConstraint = `& first_release_date >= ${thirtyDaysAgo} & first_release_date <= ${now}`;
    } else if (filter === 'This Year') {
      const oneYearAgo = now - 365 * 24 * 60 * 60;
      timeConstraint = `& first_release_date >= ${oneYearAgo} & first_release_date <= ${now}`;
    } else {
      timeConstraint = `& first_release_date <= ${now}`;
    }

    const query = `fields id,name,slug,summary,cover.url,screenshots.url,first_release_date,genres.name,platforms.name,rating,aggregated_rating,external_games.external_game_source,external_games.uid; where parent_game = null & version_parent = null & cover != null ${timeConstraint}; sort total_rating_count desc; limit ${limit};`;
    return postToIGDB('games', query);
  });
}

export function buildImageUrl(rawUrl: string, size = 't_cover_big'): string {
  if (!rawUrl) return ''
  // IGDB image urls are like: //images.igdb.com/igdb/image/upload/t_thumb/....jpg
  let fixed = rawUrl.replace(/t_[^/]+/, size)
  if (size.includes('logo')) {
    fixed = fixed.replace(/\.jpg$/i, '.png')
  }
  return fixed.startsWith('//') ? `https:${fixed}` : fixed
}

export function formatIGDBGame(g: any): Game {
  let steamAppId: string | undefined = undefined;
  if (Array.isArray(g.external_games)) {
    const steamGame = g.external_games.find((ext: any) => ext.external_game_source === 1);
    if (steamGame) {
      steamAppId = String(steamGame.uid);
    }
  }

  let developers: { name: string; logoUrl?: string }[] = [];
  let publishers: { name: string; logoUrl?: string }[] = [];
  if (Array.isArray(g.involved_companies)) {
    g.involved_companies.forEach((ic: any) => {
      if (ic.company && ic.company.name) {
        const logoUrl = ic.company.logo?.url ? buildImageUrl(ic.company.logo.url, 't_logo_med') : undefined;
        const comp = { name: ic.company.name, logoUrl };
        if (ic.developer) developers.push(comp);
        if (ic.publisher) publishers.push(comp);
      }
    });
  }

  let series: { name: string; games: { id: string; slug?: string; title: string; coverUrl: string }[] } | undefined = undefined;
  if (Array.isArray(g.collections) && g.collections.length > 0) {
    const firstCol = g.collections[0];
    const collGames = Array.isArray(firstCol.games)
      ? firstCol.games
          .filter((cg: any) => String(cg.id) !== String(g.id))
          .map((cg: any) => ({
            id: `igdb-${cg.id}`,
            slug: cg.slug || undefined,
            title: cg.name || '',
            coverUrl: cg.cover?.url ? buildImageUrl(cg.cover.url, 't_cover_big') : ''
          }))
      : [];
    series = {
      name: firstCol.name || '',
      games: collGames
    };
  }

  let dlcs: { id: string; slug?: string; title: string; coverUrl: string }[] = [];
  if (Array.isArray(g.dlcs)) {
    g.dlcs.forEach((d: any) => {
      dlcs.push({
        id: `igdb-${d.id}`,
        slug: d.slug || undefined,
        title: d.name || '',
        coverUrl: d.cover?.url ? buildImageUrl(d.cover.url, 't_cover_big') : ''
      });
    });
  }
  if (Array.isArray(g.expansions)) {
    g.expansions.forEach((e: any) => {
      // Avoid duplication if something is labeled both as dlc and expansion
      if (!dlcs.some((d) => String(d.id) === `igdb-${e.id}`)) {
        dlcs.push({
          id: `igdb-${e.id}`,
          slug: e.slug || undefined,
          title: e.name || '',
          coverUrl: e.cover?.url ? buildImageUrl(e.cover.url, 't_cover_big') : ''
        });
      }
    });
  }

  const similarGames = Array.isArray(g.similar_games)
    ? g.similar_games
        .filter((sg: any) => sg && sg.name)
        .map((sg: any) => ({
          id: `igdb-${sg.id}`,
          slug: sg.slug || undefined,
          title: sg.name || '',
          coverUrl: sg.cover?.url ? buildImageUrl(sg.cover.url, 't_cover_big') : '',
          rating: typeof sg.aggregated_rating === 'number'
            ? Math.round(sg.aggregated_rating)
            : (typeof sg.rating === 'number' ? Math.round(sg.rating) : undefined),
          releaseYear: sg.first_release_date ? new Date(sg.first_release_date * 1000).getFullYear() : undefined
        }))
        .filter((sg: any) => sg.coverUrl)
        .slice(0, 12)
    : [];

  return {
    id: `igdb-${g.id}`,
    slug: g.slug || undefined,
    title: g.name || '',
    summary: g.summary || '',
    coverUrl: g.cover?.url ? buildImageUrl(g.cover.url, 't_cover_big') : '',
    screenshotUrls: Array.isArray(g.screenshots)
      ? g.screenshots.map((s: any) => buildImageUrl(s.url, 't_screenshot_huge')).filter(Boolean)
      : [],
    artworkUrls: Array.isArray(g.artworks)
      ? g.artworks.map((a: any) => buildImageUrl(a.url, 't_screenshot_huge')).filter(Boolean)
      : [],
    rating: typeof g.aggregated_rating === 'number'
      ? Math.round(g.aggregated_rating)
      : (typeof g.rating === 'number' ? Math.round(g.rating) : 0),
    metacritic: typeof g.aggregated_rating === 'number' && g.aggregated_rating > 0
      ? Math.round(g.aggregated_rating)
      : (typeof g.rating === 'number' && g.rating > 0 ? Math.round(g.rating) : undefined),
    platforms: Array.isArray(g.platforms) ? g.platforms.map((p: any) => p.name).filter(Boolean) : [],
    genres: Array.isArray(g.genres) ? g.genres.map((ge: any) => ge.name).filter(Boolean) : [],
    releaseYear: g.first_release_date ? new Date(g.first_release_date * 1000).getFullYear() : 0,
    firstReleaseDate: typeof g.first_release_date === 'number' ? g.first_release_date : undefined,
    steamAppId,
    videos: Array.isArray(g.videos)
      ? g.videos.map((v: any) => ({ name: v.name || '', videoId: v.video_id || '' })).filter((v: any) => v.videoId)
      : [],
    developers,
    publishers,
    series,
    dlcs,
    similarGames
  }
}

export async function getGamesByIds(ids: number[]) {
  if (ids.length === 0) return [];
  const uniqueSorted = Array.from(new Set(ids)).sort((a, b) => a - b);
  const cacheKey = `igdb:games:batch:${uniqueSorted.join(',')}`;
  return getOrSetCached(cacheKey, 900, async () => {
    const query = `fields id,name,slug,summary,cover.url,screenshots.url,artworks.url,first_release_date,genres.name,platforms.name,rating,aggregated_rating,external_games.external_game_source,external_games.uid,videos.name,videos.video_id,involved_companies.developer,involved_companies.publisher,involved_companies.company.name,involved_companies.company.logo.url,collections.name,collections.games.name,collections.games.slug,collections.games.cover.url,dlcs.name,dlcs.slug,dlcs.cover.url,expansions.name,expansions.slug,expansions.cover.url,similar_games.name,similar_games.slug,similar_games.cover.url,similar_games.rating,similar_games.aggregated_rating,similar_games.first_release_date; where id = (${uniqueSorted.join(',')}); limit ${uniqueSorted.length};`;
    return postToIGDB('games', query);
  });
}

export async function getGamesByCompany(
  companyName: string,
  role: 'developer' | 'publisher' | 'company' = 'company',
  limit = 24
) {
  const normalized = companyName.trim().toLowerCase();
  if (!normalized) return [];
  const cacheKey = `igdb:company:${normalized}:${role}:${limit}`;
  return getOrSetCached(cacheKey, 900, async () => {
    const escapedName = companyName.replace(/"/g, '\\"');
    const roleConstraint =
      role === 'developer'
        ? ' & involved_companies.developer = true'
        : role === 'publisher'
          ? ' & involved_companies.publisher = true'
          : '';
    const query = `fields id,name,slug,summary,cover.url,screenshots.url,first_release_date,genres.name,platforms.name,rating,aggregated_rating,external_games.external_game_source,external_games.uid; where involved_companies.company.name = "${escapedName}" & cover != null${roleConstraint}; sort first_release_date desc; limit ${limit};`;
    return postToIGDB('games', query);
  });
}

export async function getGamePoster(gameId: number, size = 't_cover_big') {
  const res = await getGameById(gameId);
  if (!res || !res.length) return null;
  const game = res[0];
  const cover = (game as any).cover;
  if (!cover || !cover.url) return null;
  return buildImageUrl(cover.url, size);
}

export async function getGamesBySteamAppIds(appIds: string[]) {
  if (appIds.length === 0) return [];
  const uniqueSorted = Array.from(new Set(appIds.map((id) => String(id).trim()))).filter(Boolean).sort();
  if (uniqueSorted.length === 0) return [];

  const cacheKey = `igdb:steam:batch:${uniqueSorted.join(',')}`;
  return getOrSetCached(cacheKey, 1800, async () => {
    const batchSize = 50;
    let allGames: any[] = [];

    for (let i = 0; i < uniqueSorted.length; i += batchSize) {
      const chunk = uniqueSorted.slice(i, i + batchSize);
      const formattedUids = chunk.map((id) => `"${id}"`).join(',');
      const query = `fields id,name,slug,summary,cover.url,screenshots.url,artworks.url,first_release_date,genres.name,platforms.name,rating,aggregated_rating,external_games.external_game_source,external_games.uid,videos.name,videos.video_id,involved_companies.developer,involved_companies.publisher,involved_companies.company.name,involved_companies.company.logo.url,collections.name,collections.games.name,collections.games.cover.url,dlcs.name,dlcs.cover.url,expansions.name,expansions.cover.url,similar_games.name,similar_games.cover.url,similar_games.rating,similar_games.aggregated_rating,similar_games.first_release_date; where external_games.external_game_source = 1 & external_games.uid = (${formattedUids}); limit ${chunk.length};`;

      try {
        const results = await postToIGDB('games', query);
        if (Array.isArray(results)) {
          allGames = allGames.concat(results);
        }
      } catch (err) {
        console.error('Failed to fetch batch of games from IGDB:', err);
      }
    }

    return allGames;
  });
}

export async function getGameSlugsById(ids: number[]): Promise<Map<number, string>> {
  const slugMap = new Map<number, string>();
  if (ids.length === 0) return slugMap;
  const uniqueSorted = Array.from(new Set(ids)).sort((a, b) => a - b);
  const cacheKey = `igdb:slugs:${uniqueSorted.join(',')}`;

  const entries = await getOrSetCached<Array<[number, string]>>(cacheKey, 1800, async () => {
    const query = `fields id,slug; where id = (${uniqueSorted.join(',')}); limit ${uniqueSorted.length};`;
    try {
      const results = await postToIGDB('games', query);
      const list: Array<[number, string]> = [];
      for (const g of results) {
        if (g.id && g.slug) list.push([g.id, g.slug]);
      }
      return list;
    } catch (err) {
      console.error('Failed to resolve game slugs from IGDB:', err);
      return [];
    }
  });

  for (const [id, slug] of entries) {
    slugMap.set(id, slug);
  }
  return slugMap;
}

export default { searchGames, getGameById, getGamesByIds, getGamesBySteamAppIds, getPopularGames, getGamesByCompany, getGamePoster, buildImageUrl, formatIGDBGame, getGameSlugsById };

