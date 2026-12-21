import type { RequestHandler } from '@sveltejs/kit'
import { loadPopularGames } from '$lib/server/igdbData'

export const GET: RequestHandler = async ({ url }) => {
  const limitParam = url.searchParams.get('limit')
  const parsedLimit = limitParam ? Number(limitParam) : 12
  const limit = Number.isInteger(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 240) : 12
  const requestedFilter = url.searchParams.get('filter') || 'All Time'
  const filter = new Set(['All Time', 'Recent Releases', 'This Month', 'This Year']).has(requestedFilter) ? requestedFilter : 'All Time'

  try {
    const games = await loadPopularGames(limit, filter)
    return new Response(JSON.stringify(games), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=60'
      }
    })
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || String(err) }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    })
  }
}
