import type { RequestHandler } from '@sveltejs/kit';
import { jsonOk } from '$lib/server/http';

export const GET: RequestHandler = async ({ locals }) => {
  return jsonOk({ user: locals.user });
};
