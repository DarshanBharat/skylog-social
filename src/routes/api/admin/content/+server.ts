import type { RequestHandler } from '@sveltejs/kit';
import { requirePrimaryAdminAccess } from '$lib/server/adminAuth';
import { auditEvent } from '$lib/server/auditService';
import { applyAdminContentDelete, loadAdminContentSummary } from '$lib/server/adminContentService';
import { jsonOk, readJsonBody, toErrorResponse } from '$lib/server/http';
import { parseAdminDeletePayload } from '$lib/server/validation';

export const GET: RequestHandler = async (event) => {
  requirePrimaryAdminAccess(event);
  return jsonOk(await loadAdminContentSummary());
};

export const POST: RequestHandler = async (event) => {
  requirePrimaryAdminAccess(event);
  try {
    const payload = parseAdminDeletePayload(await readJsonBody(event.request));
    await applyAdminContentDelete(payload);
    await auditEvent(event, {
      eventType: 'admin_content_deleted',
      subjectType: payload.targetType,
      subjectId: payload.messageId || payload.lobbyKey || payload.gameId,
      payload: { ...payload }
    });
    return jsonOk({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
};
