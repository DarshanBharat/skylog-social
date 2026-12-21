import { moderateContent } from '$lib/moderation/pipeline';
import { appendModerationDecision, listModerationActions } from '$lib/moderation/store';
import { hideSubject, listHiddenSubjects } from '$lib/server/adminModerationStore';
import { moderateAdminRecordDeletion } from '$lib/server/adminRecordModeration';
import { listDelegatedRepoAuthRecords } from '$lib/server/delegatedRepoAuthStore';
import { listManagedRecords } from '$lib/server/managedRecordStore';
import type { ModerationInput } from '$lib/moderation/types';

export async function evaluateModerationInput(input: ModerationInput) {
  const decision = moderateContent(input);
  await appendModerationDecision(input, decision);
  return decision;
}

export async function loadAdminModerationSummary() {
  return { hiddenSubjects: await listHiddenSubjects() };
}

export async function createHiddenSubject(input: {
  subjectType: 'post' | 'review' | 'game_log' | 'group_message' | 'lobby' | 'lobby_message';
  subjectId: string;
  note?: string;
  hiddenBy: string;
}) {
  return hideSubject(input);
}

export async function loadAdminRecordsSummary() {
  const [delegatedRepoAuth, managedRecords, moderationActions] = await Promise.all([
    listDelegatedRepoAuthRecords(),
    listManagedRecords(40),
    listModerationActions(40)
  ]);

  return {
    delegatedRepoAuth: delegatedRepoAuth.map((record) => ({
      did: record.did,
      handle: record.handle,
      pds: record.pds,
      status: record.status,
      savedAt: record.savedAt,
      updatedAt: record.updatedAt,
      lastValidatedAt: record.lastValidatedAt,
      lastDeleteAttemptAt: record.lastDeleteAttemptAt,
      lastDeleteSuccessAt: record.lastDeleteSuccessAt,
      lastError: record.lastError
    })),
    managedRecords,
    moderationActions
  };
}

export async function moderateAdminRecord(input: {
  uri: string;
  note?: string;
  adminHandle: string;
  authHeader?: string | null;
}) {
  return moderateAdminRecordDeletion(input);
}
