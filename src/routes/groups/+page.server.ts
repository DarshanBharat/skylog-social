import type { PageServerLoad } from './$types';
import { loadGroupsPageData } from '$lib/server/groupsPageData';

export const load: PageServerLoad = async ({ url, request }) => {
  return loadGroupsPageData(url, request);
};
