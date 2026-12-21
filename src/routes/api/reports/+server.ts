import type { RequestHandler } from '@sveltejs/kit';
import { resolveAuthenticatedDid } from '$lib/server/atprotoService';
import { requirePrimaryAdminAccess } from '$lib/server/adminAuth';
import { auditEvent } from '$lib/server/auditService';
import { jsonOk, readJsonBody, toErrorResponse } from '$lib/server/http';
import { listReports, submitModerationReport, updateReportStatus } from '$lib/server/reportService';
import { parseReportPayload } from '$lib/server/validation';

export const GET: RequestHandler = async (event) => {
  requirePrimaryAdminAccess(event);
  const limit = Math.max(1, Math.min(100, Number(event.url.searchParams.get('limit') || 50)));
  const cursor = event.url.searchParams.get('cursor');
  const page = await listReports(limit, cursor);

  return jsonOk({
    reports: page,
    nextCursor: page.length === limit ? page[page.length - 1]?.createdAt ?? null : null
  });
};

export const POST: RequestHandler = async ({ request, locals }) => {
  try {
    let reporterDid = locals.user?.did;
    if (!reporterDid) {
      const authHeader = request.headers.get('Authorization');
      reporterDid = (await resolveAuthenticatedDid(authHeader)) || undefined;
    }

    const report = await submitModerationReport(
      parseReportPayload(await readJsonBody(request)),
      reporterDid
    );
    return jsonOk({ report }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
};

export const PATCH: RequestHandler = async (event) => {
  try {
    requirePrimaryAdminAccess(event);
    const body = await readJsonBody(event.request);
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    const status = typeof body?.status === 'string' ? body.status.trim() : '';
    const report = await updateReportStatus(id, status as any);
    await auditEvent(event, {
      eventType: 'report_status_updated',
      subjectType: report.subjectType,
      subjectId: report.subjectId,
      payload: { reportId: id, status }
    });
    return jsonOk({ report });
  } catch (error) {
    return toErrorResponse(error, 'Failed to update report');
  }
};
