import type { RequestHandler } from '@sveltejs/kit'
import { getGamesByIds, formatIGDBGame } from '$lib/igdb/igdbClient'

export const GET: RequestHandler = async ({ url }) => {
  const idsParam = url.searchParams.get('ids')
  if (!idsParam) {
    return new Response(JSON.stringify([]), {
      headers: { 'Content-Type': 'application/json' }
    })
  }

  const ids = idsParam
    .split(',')
    .map((id) => id.trim())
    .filter((id) => /^(?:igdb-)?\d+$/.test(id))
    .slice(0, 50)

  if (ids.length === 0) {
    return new Response(JSON.stringify([]), {
      headers: { 'Content-Type': 'application/json' }
    })
  }

  try {
    const igdbIds: number[] = []

    ids.forEach((id) => {
      const cleanId = id.replace('igdb-', '')
      const num = parseInt(cleanId)
      if (!isNaN(num)) {
        igdbIds.push(num)
      }
    })

    const rawIGDB = igdbIds.length > 0 ? await getGamesByIds(igdbIds).catch(() => []) : []
    const formattedIGDB = rawIGDB.map((g: any) => formatIGDBGame(g))

    const gamesMap = new Map<string, any>()
    formattedIGDB.forEach((g: any) => gamesMap.set(g.id, g))
    formattedIGDB.forEach((g: any) => gamesMap.set(g.id.replace('igdb-', ''), g))

    const orderedResults = ids.map((id) => gamesMap.get(id)).filter(Boolean)

    return new Response(JSON.stringify(orderedResults), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=600, stale-while-revalidate=120'
      }
    })
  } catch (err: any) {
    console.error('API batch endpoint error:', err)
    return new Response(JSON.stringify({ error: err.message || String(err) }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    })
  }
}
