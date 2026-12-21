import { createModerationReport, listModerationReports, updateModerationReportStatus } from '$lib/moderation/store';
import { HttpError } from './http';
import type { ValidatedReportInput } from './validation';
import type { ModerationReport } from '$lib/moderation/types';

export async function listReports(limit = 100, cursor: string | null = null) {
  return listModerationReports(limit, cursor);
}

export async function updateReportStatus(id: string, status: ModerationReport['status']) {
  if (!['open', 'triaged', 'actioned', 'dismissed'].includes(status)) {
    throw new HttpError(400, 'Invalid report status');
  }

  const report = await updateModerationReportStatus(id, status);
  if (!report) {
    throw new HttpError(404, 'Report not found');
  }
  return report;
}

export async function submitModerationReport(
  input: ValidatedReportInput,
  reporterDid: string | undefined
) {
  if (!reporterDid) {
    throw new HttpError(401, 'Authentication required to submit a report');
  }

  return createModerationReport({
    subjectType: input.subjectType,
    subjectId: input.subjectId,
    reason: input.reason,
    reportedUserDid: input.reportedUserDid,
    reporterDid,
    description: input.description,
    evidence: input.evidence
  });
}
