import type { RequestHandler } from '@sveltejs/kit'
import { searchGames, getGamePoster } from '$lib/igdb/igdbClient'

export const GET: RequestHandler = async ({ url }) => {
  const q = url.searchParams.get('q') || ''
  if (!q) return new Response(JSON.stringify({ error: 'missing query parameter q' }), { status: 400 })
  if (q.length > 200) return new Response(JSON.stringify({ error: 'query is too long' }), { status: 400 })

  try {
    const results: any[] = await searchGames(q, 10)
    const posters = await Promise.all(results.map(async (g) => {
      try {
        const poster = await getGamePoster(g.id)
        return {
          id: `igdb-${g.id}`,
          name: g.name,
          poster: poster || null
        }
      } catch (err) {
        console.warn(`Failed to fetch poster for game ${g.id}:`, err)
        return {
          id: `igdb-${g.id}`,
          name: g.name,
          poster: null
        }
      }
    }))
    return new Response(JSON.stringify(posters), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=600, stale-while-revalidate=120'
      }
    })
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || String(err) }), { status: 500 })
  }
}

