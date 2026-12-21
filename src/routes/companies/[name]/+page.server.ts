import type { PageServerLoad } from './$types';
import { loadCompanyGames } from '$lib/server/igdbData';

export const load: PageServerLoad = async ({ params, url }) => {
  const companyName = decodeURIComponent(params.name);
  const roleParam = url.searchParams.get('role');
  const role = roleParam === 'developer' || roleParam === 'publisher' ? roleParam : 'company';
  const logoUrl = url.searchParams.get('logo') || '';

  const games = await loadCompanyGames(companyName, role).catch(() => []);

  return {
    companyName,
    role,
    logoUrl,
    games
  };
};
