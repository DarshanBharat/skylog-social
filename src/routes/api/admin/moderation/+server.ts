import type { RequestHandler } from '@sveltejs/kit';
import { requirePrimaryAdminAccess } from '$lib/server/adminAuth';
import { auditEvent } from '$lib/server/auditService';
import { createHiddenSubject, loadAdminModerationSummary } from '$lib/server/moderationDecisionService';
import { jsonOk, readJsonBody, toErrorResponse } from '$lib/server/http';
import { parseAdminHidePayload } from '$lib/server/validation';

export const GET: RequestHandler = async (event) => {
  requirePrimaryAdminAccess(event);
  return jsonOk(await loadAdminModerationSummary());
};

export const POST: RequestHandler = async (event) => {
  try {
    const admin = requirePrimaryAdminAccess(event);
    const body = parseAdminHidePayload(await readJsonBody(event.request));
    const hiddenSubject = await createHiddenSubject({
      subjectType: body.subjectType,
      subjectId: body.subjectId,
      note: body.note,
      hiddenBy: admin.handle || 'unknown-admin'
    });
    await auditEvent(event, {
      eventType: 'admin_subject_hidden',
      subjectType: body.subjectType,
      subjectId: body.subjectId,
      payload: { note: body.note }
    });
    return jsonOk({ hiddenSubject }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
};
