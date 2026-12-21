import type {
  ModerationActionRecord,
  ModerationAuditEntry,
  ModerationDecision,
  ModerationInput,
  ModerationReport
} from './types';
import { getServerPersistence } from '$lib/server/persistence';

export async function appendModerationDecision(input: ModerationInput, decision: ModerationDecision) {
  await getServerPersistence().moderation.appendDecision(input, decision);
}

export async function createModerationReport(
  report: Omit<ModerationReport, 'id' | 'status' | 'createdAt'>
) {
  return getServerPersistence().moderation.createReport(report);
}

export async function listModerationReports(limit = 100, cursor: string | null = null) {
  return getServerPersistence().moderation.listReports(limit, cursor);
}

export async function updateModerationReportStatus(
  id: string,
  status: ModerationReport['status']
) {
  return getServerPersistence().moderation.updateReportStatus(id, status);
}

export async function listModerationAudit(limit = 100, cursor: string | null = null) {
  return getServerPersistence().moderation.listAudit(limit, cursor);
}

export async function createModerationAuditEntry(
  entry: Omit<ModerationAuditEntry, 'id' | 'createdAt'>
) {
  return getServerPersistence().moderation.appendAudit(entry);
}

export async function listModerationActions(limit = 100) {
  return getServerPersistence().moderation.listActions(limit);
}

export async function createModerationActionRecord(
  action: Omit<ModerationActionRecord, 'id' | 'createdAt'>
) {
  return getServerPersistence().moderation.createActionRecord(action);
}
