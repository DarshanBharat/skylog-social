import type { RequestHandler } from '@sveltejs/kit';
import { requirePrimaryAdminAccess } from '$lib/server/adminAuth';
import { auditEvent } from '$lib/server/auditService';
import { loadAdminRecordsSummary, moderateAdminRecord } from '$lib/server/moderationDecisionService';
import { jsonOk, readJsonBody, toErrorResponse } from '$lib/server/http';
import { parseAdminRecordPayload } from '$lib/server/validation';

export const GET: RequestHandler = async (event) => {
  requirePrimaryAdminAccess(event);
  return jsonOk(await loadAdminRecordsSummary());
};

export const POST: RequestHandler = async (event) => {
  try {
    const admin = requirePrimaryAdminAccess(event);
    const body = parseAdminRecordPayload(await readJsonBody(event.request));
    const result = await moderateAdminRecord({
      uri: body.uri,
      note: body.note,
      adminHandle: admin.handle || 'unknown-admin',
      authHeader: event.request.headers.get('Authorization')
    });
    await auditEvent(event, {
      eventType: 'admin_record_moderated',
      subjectType: 'bluesky_post',
      subjectId: body.uri,
      payload: { note: body.note, result }
    });
    return jsonOk({ ...result });
  } catch (error) {
    return toErrorResponse(error, 'Failed to moderate record');
  }
};
