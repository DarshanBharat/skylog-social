import type { RequestHandler } from '@sveltejs/kit'
import { loadCompanyGames } from '$lib/server/igdbData'

export const GET: RequestHandler = async ({ url }) => {
  const name = url.searchParams.get('name')
  const roleParam = url.searchParams.get('role')
  const role = roleParam === 'developer' || roleParam === 'publisher' ? roleParam : 'company'
  if (!name) {
    return new Response(JSON.stringify([]), {
      headers: { 'Content-Type': 'application/json' }
    })
  }
  if (name.length > 200) {
    return new Response(JSON.stringify({ error: 'company name is too long' }), { status: 400, headers: { 'Content-Type': 'application/json' } })
  }

  try {
    const games = await loadCompanyGames(name, role)
    return new Response(JSON.stringify(games), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=600, stale-while-revalidate=120'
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
