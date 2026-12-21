import type { PageServerLoad } from './$types';
import { loadProfilePageData } from '$lib/server/profilePageData';

export const load: PageServerLoad = async ({ params, fetch }) => {
  return loadProfilePageData(params.handle, fetch);
};
