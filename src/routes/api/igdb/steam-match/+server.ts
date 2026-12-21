import type { RequestHandler } from '@sveltejs/kit';
import { getGamesBySteamAppIds, formatIGDBGame } from '$lib/igdb/igdbClient';

export const POST: RequestHandler = async ({ request }) => {
  try {
    const { appIds } = await request.json();
    if (!Array.isArray(appIds) || appIds.length === 0 || appIds.length > 500 ||
        appIds.some((id) => (typeof id !== 'string' && typeof id !== 'number') || !/^\d{1,12}$/.test(String(id)))) {
      return new Response(JSON.stringify([]), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const rawGames = await getGamesBySteamAppIds(appIds);
    const formattedGames = rawGames.map((g: any) => formatIGDBGame(g));
    
    return new Response(JSON.stringify(formattedGames), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};

