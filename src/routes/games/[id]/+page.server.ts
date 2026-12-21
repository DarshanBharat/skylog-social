import type { PageServerLoad } from './$types';
import { formatIGDBGame, getGameBySlug, getGamesByIds } from '$lib/igdb/igdbClient';
import { getSkylogLogs } from '$lib/server/skylogLogs';
import { redirect } from '@sveltejs/kit';

async function readJsonIfOk(responsePromise: Promise<Response>) {
  try {
    const response = await responsePromise;
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export const load: PageServerLoad = async ({ params, fetch, request, locals, setHeaders }) => {
  if (!locals.user) {
    setHeaders({ 'cache-control': 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400' });
  }
  const routeParam = params.id;
  const numericId = parseInt(routeParam.replace('igdb-', ''), 10);

  let initialGame: any = null;

  if (routeParam.startsWith('igdb-') && !Number.isNaN(numericId)) {
    try {
      const games = await getGamesByIds([numericId]);
      initialGame = games.length > 0 ? formatIGDBGame(games[0]) : null;
    } catch (error) {
      console.error('Failed to load initial game data on server:', error);
    }
    if (initialGame && initialGame.slug) {
      const url = new URL(request.url);
      url.searchParams.delete('x-sveltekit-invalidated');
      const qs = url.searchParams.toString();
      redirect(302, `/games/${initialGame.slug}${qs ? `?${qs}` : ''}`);
    }
  } else {
    try {
      const games = await getGameBySlug(routeParam);
      initialGame = games.length > 0 ? formatIGDBGame(games[0]) : null;
    } catch (error) {
      console.error('Failed to load initial game data on server by slug:', error);
    }
  }

  const gameId = initialGame?.id || routeParam;
  const gId = String(gameId);

  const initialGameLogsPromise = getSkylogLogs({
    gameId: gId,
    limit: 10,
    actorDid: locals.user?.did
  }).then(res => res.logs ?? []).catch(() => []);

  const hltbPromise = initialGame?.title
    ? readJsonIfOk(fetch(`/api/hltb?q=${encodeURIComponent(initialGame.title)}`))
    : Promise.resolve(null);

  const steamPromise = initialGame?.steamAppId
    ? readJsonIfOk(fetch(`/api/steam?appid=${encodeURIComponent(initialGame.steamAppId)}`))
    : Promise.resolve(null);

  const initialGameLogsPayload = await initialGameLogsPromise;
  const initialGameLogs = Array.isArray(initialGameLogsPayload)
    ? initialGameLogsPayload
    : (Array.isArray((initialGameLogsPayload as any)?.logs) ? (initialGameLogsPayload as any).logs : []);

  return {
    gameId,
    initialGame,
    initialGameLogs,
    hasInitialGameLogs: initialGameLogs.length > 0,
    streamed: {
      hltb: hltbPromise,
      steam: steamPromise
    }
  };
};
