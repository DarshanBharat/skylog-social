import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { measureRequestStage } from '$lib/server/requestMetrics';
import { getOrSetCached, deleteCached } from '$lib/server/cache';

const HLTB_BASE_URL = 'https://howlongtobeat.com';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function secondsToHours(seconds: number): number | null {
  if (!seconds || seconds <= 0) return null;
  return Math.round((seconds / 3600) * 10) / 10;
}

async function fetchAuthToken(): Promise<string | null> {
  return getOrSetCached<string | null>('hltb:auth:token', 600, async () => {
    try {
      const timestamp = Date.now();
      const response = await measureRequestStage('upstream.hltb_auth', () =>
        fetch(`${HLTB_BASE_URL}/api/search/site/init?t=${timestamp}`, {
          headers: {
            'User-Agent': USER_AGENT,
            'Referer': HLTB_BASE_URL
          }
        })
      );
      if (!response.ok) {
        console.error(`Failed to fetch HLTB auth token: ${response.status}`);
        return null;
      }
      const data = await response.json() as any;
      return typeof data?.token === 'string' ? data.token : null;
    } catch (error) {
      console.error('Error fetching HLTB auth token:', error);
      return null;
    }
  });
}

export const GET: RequestHandler = async ({ url }) => {
  const q = url.searchParams.get('q');
  if (!q) {
    return json({ error: 'Missing query parameter q', results: [] }, { status: 400 });
  }
  if (q.length > 200) {
    return json({ error: 'Query is too long', results: [] }, { status: 400 });
  }

  const normalizedQ = q.trim().toLowerCase();

  try {
    const formattedResults = await getOrSetCached<any[] | null>(`hltb:search:${normalizedQ}`, 1800, async () => {
      const token = await fetchAuthToken();
      if (!token) {
        return null;
      }

      const searchTerms = q.split(' ').filter((term) => term.length > 0);
      const requestBody = {
        searchType: 'games',
        searchTerms: searchTerms,
        searchPage: 1,
        size: 20,
        searchOptions: {
          games: {
            userId: 0,
            platform: '',
            sortCategory: 'popular',
            rangeCategory: 'main',
            rangeTime: { min: 0, max: 0 },
            gameplay: { perspective: '', flow: '', genre: '' },
            year: '',
            modifier: ''
          },
          users: { sortCategory: 'postcount' },
          lists: { sortCategory: 'follows' },
          filter: '',
          sort: 0,
          randomizer: 0
        },
        useCache: true
      };

      const searchRes = await measureRequestStage('upstream.hltb_search', () =>
        fetch(`${HLTB_BASE_URL}/api/search/site`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': USER_AGENT,
            'Referer': HLTB_BASE_URL,
            'x-auth-token': token
          },
          body: JSON.stringify(requestBody)
        })
      );

      if (!searchRes.ok) {
        if (searchRes.status === 401 || searchRes.status === 403) {
          void deleteCached('hltb:auth:token');
        }
        console.error(`HLTB search POST request failed: ${searchRes.status}`);
        return null;
      }

      const searchData = await searchRes.json() as any;
      const rawResults = searchData.data || [];

      return rawResults.map((game: any) => ({
        gameId: game.game_id,
        gameName: game.game_name,
        gameImageUrl: game.game_image ? `https://howlongtobeat.com/games/${game.game_image}` : null,
        mainStory: secondsToHours(game.comp_main),
        mainExtra: secondsToHours(game.comp_plus),
        completionist: secondsToHours(game.comp_100)
      }));
    });

    if (!formattedResults) {
      return json({ error: 'HLTB lookup failed', results: [] }, { status: 502 });
    }

    return json(
      { results: formattedResults },
      {
        headers: {
          'Cache-Control': 'public, max-age=1800, stale-while-revalidate=300'
        }
      }
    );
  } catch (err: any) {
    console.error('Failed to query HowLongToBeat for q =', q, 'Error:', err);
    return json({ error: err.message || 'HLTB scraper error', results: [] }, { status: 500 });
  }
};
