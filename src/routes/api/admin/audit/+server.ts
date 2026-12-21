import type { RequestHandler } from '@sveltejs/kit';
import { listModerationAudit } from '$lib/moderation/store';
import { requirePrimaryAdminAccess } from '$lib/server/adminAuth';
import { jsonOk, toErrorResponse } from '$lib/server/http';

export const GET: RequestHandler = async (event) => {
  try {
    requirePrimaryAdminAccess(event);
    const limit = Math.max(1, Math.min(100, Number(event.url.searchParams.get('limit') || 25)));
    const cursor = event.url.searchParams.get('cursor');
    const page = await listModerationAudit(limit, cursor);

    return jsonOk({
      audit: page,
      nextCursor: page.length === limit ? page[page.length - 1]?.createdAt ?? null : null
    });
  } catch (error) {
    return toErrorResponse(error, 'Failed to load audit events');
  }
};
