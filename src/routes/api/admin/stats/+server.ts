import type { RequestHandler } from '@sveltejs/kit';
import { requirePrimaryAdminAccess } from '$lib/server/adminAuth';
import { loadAdminStats } from '$lib/server/adminStatsService';
import { jsonOk, toErrorResponse } from '$lib/server/http';

export const GET: RequestHandler = async (event) => {
  try {
    requirePrimaryAdminAccess(event);
    return jsonOk(await loadAdminStats());
  } catch (error) {
    return toErrorResponse(error, 'Failed to load admin stats');
  }
};
