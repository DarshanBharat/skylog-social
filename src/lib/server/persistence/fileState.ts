import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type {
  ModerationActionRecord,
  ModerationAuditEntry,
  ModerationDecision,
  ModerationInput,
  ModerationReport
} from '$lib/moderation/types';
import type { ServerPersistence } from './contracts';
import { decryptJson, encryptJson } from '$lib/server/crypto';
import {
  type DelegatedRepoAuthRecord,
  getLobbyKey,
  type HiddenSubjectRecord,
  type ManagedRecord,
  type StoredGroupChatMessage,
  type StoredLobby
} from './models';
import { makeId } from './ids';

const MANAGED_RECORDS_PATH = join(process.cwd(), 'data', 'skylog-managed-records.json');
const DELEGATED_AUTH_PATH = join(process.cwd(), 'data', 'skylog-delegated-repo-auth.json');
const ADMIN_MODERATION_PATH = join(process.cwd(), 'data', 'skylog-admin-moderation.json');
const GROUP_CHAT_PATH = join(process.cwd(), 'data', 'skylog-group-chat.json');
const LOBBY_PATH = join(process.cwd(), 'data', 'skylog-lobbies.json');
const MODERATION_PATH = join(process.cwd(), 'data', 'skylog-moderation.json');

type ModerationStoreShape = {
  reports: ModerationReport[];
  actions: ModerationActionRecord[];
  decisions: Array<ModerationDecision & { subjectType: string; subjectId: string; createdAt: string }>;
  audit: ModerationAuditEntry[];
};

type EncryptedSessionPayload = {
  __encrypted_session: string;
};

type StoredDelegatedRepoAuthRecord = Omit<DelegatedRepoAuthRecord, 'session'> & {
  session: Record<string, unknown> | EncryptedSessionPayload;
};

async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(path, 'utf-8');
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' ? parsed : fallback) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, 2), 'utf-8');
}

function createEmptyModerationStore(): ModerationStoreShape {
  return {
    reports: [],
    actions: [],
    decisions: [],
    audit: []
  };
}

function serializeDelegatedSession(session: Record<string, unknown>): EncryptedSessionPayload {
  return {
    __encrypted_session: encryptJson(session)
  };
}

function deserializeDelegatedSession(value: unknown): Record<string, unknown> {
  if (
    value &&
    typeof value === 'object' &&
    '__encrypted_session' in value &&
    typeof (value as EncryptedSessionPayload).__encrypted_session === 'string'
  ) {
    return decryptJson<Record<string, unknown>>((value as EncryptedSessionPayload).__encrypted_session);
  }

  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

export function createFilePersistence(): ServerPersistence {
  return {
    managedRecords: {
      async upsert(record) {
        const store = await readJsonFile<{ records?: ManagedRecord[] }>(MANAGED_RECORDS_PATH, { records: [] });
        const existing = (store.records || []).find((item) => item.uri === record.uri);
        const next = [{ ...existing, ...record,
          moderationState: existing?.moderationState || record.moderationState,
          deletedAt: existing?.deletedAt,
          deletedBy: existing?.deletedBy,
          deletionPath: existing?.deletionPath,
          deletionError: existing?.deletionError,
          lastModeratedAt: existing?.lastModeratedAt
        }, ...(store.records || []).filter((item) => item.uri !== record.uri)];
        await writeJsonFile(MANAGED_RECORDS_PATH, { records: next });
        return next[0];
      },
      async getByUri(uri) {
        const store = await readJsonFile<{ records?: ManagedRecord[] }>(MANAGED_RECORDS_PATH, { records: [] });
        return (store.records || []).find((item) => item.uri === uri) || null;
      },
      async list(limit = 100) {
        const store = await readJsonFile<{ records?: ManagedRecord[] }>(MANAGED_RECORDS_PATH, { records: [] });
        return (store.records || [])
          .slice()
          .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
          .slice(0, limit);
      },
      async markModerationState(uri, input) {
        const store = await readJsonFile<{ records?: ManagedRecord[] }>(MANAGED_RECORDS_PATH, { records: [] });
        const now = new Date().toISOString();
        const next = (store.records || []).map((item) => {
          if (item.uri !== uri) return item;
          return {
            ...item,
            moderationState: input.moderationState,
            deletedAt: input.moderationState === 'deleted' ? now : item.deletedAt,
            deletedBy: input.deletedBy || item.deletedBy,
            deletionPath: input.deletionPath || item.deletionPath,
            deletionError: input.deletionError,
            lastModeratedAt: now,
            updatedAt: now
          };
        });
        await writeJsonFile(MANAGED_RECORDS_PATH, { records: next });
        return next.find((item) => item.uri === uri) || null;
      }
    },
    delegatedRepoAuth: {
      async upsert(record) {
        const store = await readJsonFile<{ records?: StoredDelegatedRepoAuthRecord[] }>(
          DELEGATED_AUTH_PATH,
          { records: [] }
        );
        const existing = (store.records || []).find((item) => item.did === record.did);
        const nextRecord: DelegatedRepoAuthRecord = {
          ...existing,
          ...record,
          session: record.session,
          status: 'active',
          revokedAt: undefined,
          updatedAt: new Date().toISOString()
        };
        const storedRecord = {
          ...nextRecord,
          session: serializeDelegatedSession(record.session)
        };
        const next = [storedRecord, ...(store.records || []).filter((item) => item.did !== record.did)];
        await writeJsonFile(DELEGATED_AUTH_PATH, { records: next });
        return nextRecord;
      },
      async getByDid(did) {
        const store = await readJsonFile<{ records?: StoredDelegatedRepoAuthRecord[] }>(
          DELEGATED_AUTH_PATH,
          { records: [] }
        );
        const record = (store.records || []).find((item) => item.did === did);
        return record ? { ...record, session: deserializeDelegatedSession(record.session) } : null;
      },
      async deleteByDid(did) {
        const store = await readJsonFile<{ records?: StoredDelegatedRepoAuthRecord[] }>(
          DELEGATED_AUTH_PATH,
          { records: [] }
        );
        await writeJsonFile(DELEGATED_AUTH_PATH, {
          records: (store.records || []).filter((item) => item.did !== did)
        });
      },
      async revoke(did, reason) {
        const store = await readJsonFile<{ records?: StoredDelegatedRepoAuthRecord[] }>(
          DELEGATED_AUTH_PATH,
          { records: [] }
        );
        const now = new Date().toISOString();
        const next = (store.records || []).map((item) =>
          item.did === did
            ? {
                ...item,
                status: 'revoked' as const,
                revokedAt: now,
                lastError: reason || item.lastError,
                updatedAt: now
              }
            : item
        );
        await writeJsonFile(DELEGATED_AUTH_PATH, { records: next });
        const record = next.find((item) => item.did === did);
        return record ? { ...record, session: deserializeDelegatedSession(record.session) } : null;
      },
      async noteValidation(did, input) {
        const store = await readJsonFile<{ records?: StoredDelegatedRepoAuthRecord[] }>(
          DELEGATED_AUTH_PATH,
          { records: [] }
        );
        const now = new Date().toISOString();
        const next = (store.records || []).map((item) => {
          if (item.did !== did) return item;
          return {
            ...item,
            lastValidatedAt: now,
            lastDeleteAttemptAt: input.deleteAttempt ? now : item.lastDeleteAttemptAt,
            lastDeleteSuccessAt: input.ok && input.deleteAttempt ? now : item.lastDeleteSuccessAt,
            lastError: input.ok ? undefined : input.error || item.lastError,
            updatedAt: now
          };
        });
        await writeJsonFile(DELEGATED_AUTH_PATH, { records: next });
        const record = next.find((item) => item.did === did);
        return record ? { ...record, session: deserializeDelegatedSession(record.session) } : null;
      },
      async list() {
        const store = await readJsonFile<{ records?: StoredDelegatedRepoAuthRecord[] }>(
          DELEGATED_AUTH_PATH,
          { records: [] }
        );
        return (store.records || [])
          .map((record) => ({ ...record, session: deserializeDelegatedSession(record.session) }))
          .slice()
          .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      }
    },
    adminModeration: {
      async listHiddenSubjects() {
        const store = await readJsonFile<{ hiddenSubjects?: HiddenSubjectRecord[] }>(
          ADMIN_MODERATION_PATH,
          { hiddenSubjects: [] }
        );
        return store.hiddenSubjects || [];
      },
      async hideSubject(input) {
        const store = await readJsonFile<{ hiddenSubjects?: HiddenSubjectRecord[] }>(
          ADMIN_MODERATION_PATH,
          { hiddenSubjects: [] }
        );
        const nextRecord: HiddenSubjectRecord = {
          ...input,
          id: makeId('hidden'),
          hiddenAt: new Date().toISOString()
        };
        const next = [
          nextRecord,
          ...(store.hiddenSubjects || []).filter(
            (subject) =>
              !(subject.subjectType === input.subjectType && subject.subjectId === input.subjectId)
          )
        ];
        await writeJsonFile(ADMIN_MODERATION_PATH, { hiddenSubjects: next });
        return nextRecord;
      }
    },
    adminContent: {
      async readGroupChatStore() {
        return readJsonFile<Record<string, StoredGroupChatMessage[]>>(GROUP_CHAT_PATH, {});
      },
      async writeGroupChatStore(store) {
        await writeJsonFile(GROUP_CHAT_PATH, store);
      },
      async listGroupChatMessages(gameId) {
        const store = await readJsonFile<Record<string, StoredGroupChatMessage[]>>(GROUP_CHAT_PATH, {});
        return store[gameId] || [];
      },
      async upsertGroupChatMessage(gameId, message, maxMessages) {
        const store = await readJsonFile<Record<string, StoredGroupChatMessage[]>>(GROUP_CHAT_PATH, {});
        const existing = Array.isArray(store[gameId]) ? store[gameId] : [];
        store[gameId] = [...existing.filter((item) => item.id !== message.id), message].slice(-maxMessages);
        await writeJsonFile(GROUP_CHAT_PATH, store);
        return message;
      },
      async deleteGroupChatMessage(gameId, messageId) {
        const store = await readJsonFile<Record<string, StoredGroupChatMessage[]>>(GROUP_CHAT_PATH, {});
        const existing = Array.isArray(store[gameId]) ? store[gameId] : [];
        const next = existing.filter((item) => String(item.id) !== messageId);
        store[gameId] = next;
        await writeJsonFile(GROUP_CHAT_PATH, store);
        return next.length !== existing.length;
      },
      async readLobbyStore() {
        const payload = await readJsonFile<{ lobbies?: StoredLobby[] }>(LOBBY_PATH, { lobbies: [] });
        return Array.isArray(payload.lobbies) ? payload.lobbies : [];
      },
      async writeLobbyStore(lobbies) {
        await writeJsonFile(LOBBY_PATH, { lobbies });
      },
      async upsertLobby(lobby, maxLobbies) {
        const lobbies = await readJsonFile<{ lobbies?: StoredLobby[] }>(LOBBY_PATH, { lobbies: [] });
        const existing = (lobbies.lobbies || []).find((item) => getLobbyKey(item) === getLobbyKey(lobby));
        const updatedAt = new Date().toISOString();
        const nextLobby = {
          ...existing,
          ...lobby,
          createdAt: existing?.createdAt || lobby.createdAt || updatedAt,
          updatedAt
        };
        const next = [
          nextLobby,
          ...(lobbies.lobbies || []).filter((item) => getLobbyKey(item) !== getLobbyKey(lobby))
        ].slice(0, maxLobbies);
        await writeJsonFile(LOBBY_PATH, { lobbies: next });
        return nextLobby;
      },
      async deleteLobby(lobbyKey) {
        const lobbies = await readJsonFile<{ lobbies?: StoredLobby[] }>(LOBBY_PATH, { lobbies: [] });
        const next = (lobbies.lobbies || []).filter((item) => getLobbyKey(item) !== lobbyKey);
        await writeJsonFile(LOBBY_PATH, { lobbies: next });
        return next.length !== (lobbies.lobbies || []).length;
      },
      async deleteLobbyMessage(lobbyKey, messageId) {
        const lobbies = await readJsonFile<{ lobbies?: StoredLobby[] }>(LOBBY_PATH, { lobbies: [] });
        let changed = false;
        const next = (lobbies.lobbies || []).map((lobby) => {
          if (getLobbyKey(lobby) !== lobbyKey) return lobby;
          const currentMessages = Array.isArray(lobby.lobbyChat) ? lobby.lobbyChat : [];
          const nextMessages = currentMessages.filter((message) => String(message.id) !== messageId);
          changed = changed || nextMessages.length !== currentMessages.length;
          return {
            ...lobby,
            lobbyChat: nextMessages
          };
        });
        await writeJsonFile(LOBBY_PATH, { lobbies: next });
        return changed;
      },
      async removeLobbyByUri(uri) {
        const lobbies = await readJsonFile<{ lobbies?: StoredLobby[] }>(LOBBY_PATH, { lobbies: [] });
        const next = (lobbies.lobbies || []).filter((lobby) => String(lobby.uri || '') !== uri);
        await writeJsonFile(LOBBY_PATH, { lobbies: next });
        return next.length !== (lobbies.lobbies || []).length;
      }
    },
    moderation: {
      async appendDecision(input, decision) {
        const store = await readJsonFile<ModerationStoreShape>(MODERATION_PATH, createEmptyModerationStore());
        const now = new Date().toISOString();
        store.decisions.unshift({
          ...decision,
          subjectType: input.subjectType,
          subjectId: input.subjectId,
          createdAt: now
        });
        store.audit.unshift({
          id: makeId('audit'),
          eventType: 'pipeline_decision',
          subjectType: input.subjectType,
          subjectId: input.subjectId,
          payload: {
            action: decision.action,
            labels: decision.labels.map((label) => label.key),
            spamScore: decision.spamScore,
            toxicityScore: decision.toxicityScore
          },
          createdAt: now
        });
        store.decisions = store.decisions.slice(0, 2000);
        store.audit = store.audit.slice(0, 5000);
        await writeJsonFile(MODERATION_PATH, store);
      },
      async createReport(report) {
        const store = await readJsonFile<ModerationStoreShape>(MODERATION_PATH, createEmptyModerationStore());
        const next: ModerationReport = {
          ...report,
          id: makeId('report'),
          status: 'open',
          createdAt: new Date().toISOString()
        };
        store.reports.unshift(next);
        store.audit.unshift({
          id: makeId('audit'),
          eventType: 'report_created',
          subjectType: report.subjectType,
          subjectId: report.subjectId,
          payload: { ...next },
          createdAt: new Date().toISOString()
        });
        await writeJsonFile(MODERATION_PATH, store);
        return next;
      },
      async listReports(limit = 100, cursor = null) {
        const store = await readJsonFile<ModerationStoreShape>(MODERATION_PATH, createEmptyModerationStore());
        const cursorTime = cursor ? Date.parse(cursor) : NaN;
        return (store.reports || [])
          .filter((report) => {
            if (!Number.isFinite(cursorTime)) return true;
            return new Date(report.createdAt).getTime() < cursorTime;
          })
          .slice(0, limit);
      },
      async appendAudit(entry) {
        const store = await readJsonFile<ModerationStoreShape>(MODERATION_PATH, createEmptyModerationStore());
        const next: ModerationAuditEntry = {
          ...entry,
          id: makeId('audit'),
          createdAt: new Date().toISOString()
        };
        store.audit.unshift(next);
        store.audit = store.audit.slice(0, 5000);
        await writeJsonFile(MODERATION_PATH, store);
        return next;
      },
      async updateReportStatus(id, status) {
        const store = await readJsonFile<ModerationStoreShape>(MODERATION_PATH, createEmptyModerationStore());
        const report = store.reports.find((item) => item.id === id);
        if (!report) return null;
        report.status = status;
        store.audit.unshift({
          id: makeId('audit'),
          eventType: 'action_created',
          subjectType: report.subjectType,
          subjectId: report.subjectId,
          payload: {
            reportId: id,
            status
          },
          createdAt: new Date().toISOString()
        });
        await writeJsonFile(MODERATION_PATH, store);
        return report;
      },
      async listAudit(limit = 100, cursor = null) {
        const store = await readJsonFile<ModerationStoreShape>(MODERATION_PATH, createEmptyModerationStore());
        const cursorTime = cursor ? Date.parse(cursor) : NaN;
        return (store.audit || [])
          .filter((entry) => {
            if (!Number.isFinite(cursorTime)) return true;
            return new Date(entry.createdAt).getTime() < cursorTime;
          })
          .slice(0, limit);
      },
      async listActions(limit = 100) {
        const store = await readJsonFile<ModerationStoreShape>(MODERATION_PATH, createEmptyModerationStore());
        return store.actions.slice(0, limit);
      },
      async createActionRecord(action) {
        const store = await readJsonFile<ModerationStoreShape>(MODERATION_PATH, createEmptyModerationStore());
        const next: ModerationActionRecord = {
          ...action,
          id: makeId('action'),
          createdAt: new Date().toISOString()
        };
        store.actions.unshift(next);
        store.audit.unshift({
          id: makeId('audit'),
          eventType: 'action_created',
          subjectType: action.subjectType,
          subjectId: action.subjectId,
          payload: { ...next },
          createdAt: new Date().toISOString()
        });
        await writeJsonFile(MODERATION_PATH, store);
        return next;
      }
    }
  };
}
