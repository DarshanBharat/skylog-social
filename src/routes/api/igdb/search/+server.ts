import type { RequestHandler } from '@sveltejs/kit'
import { loadSearchGames } from '$lib/server/igdbData'

export const GET: RequestHandler = async ({ url }) => {
  const q = url.searchParams.get('q') || ''
  if (q.length > 200) {
    return new Response(JSON.stringify({ error: 'query is too long' }), { status: 400, headers: { 'Content-Type': 'application/json' } })
  }
  if (!q) {
    return new Response(JSON.stringify([]), {
      headers: {
        'Content-Type': 'application/json'
      }
    })
  }

  const limitParam = url.searchParams.get('limit')
  const parsedLimit = limitParam ? Number(limitParam) : 10
  const limit = Number.isInteger(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 50) : 10

  try {
    const games = await loadSearchGames(q, limit)
    return new Response(JSON.stringify(games), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=60'
      }
    })
  } catch (err: any) {
    console.error('API search endpoint error:', err)
    return new Response(JSON.stringify({ error: err.message || String(err) }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    })
  }
}
