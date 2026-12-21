import type {
  ModerationActionRecord,
  ModerationAuditEntry,
  ModerationDecision,
  ModerationInput,
  ModerationReport
} from '$lib/moderation/types';
import type {
  DelegatedRepoAuthRecord,
  HiddenSubjectRecord,
  ManagedRecord,
  ManagedRecordModerationUpdate,
  StoredGroupChatMessage,
  StoredLobby
} from './models';

export interface ServerPersistence {
  managedRecords: {
    upsert(record: ManagedRecord): Promise<ManagedRecord>;
    getByUri(uri: string): Promise<ManagedRecord | null>;
    list(limit?: number): Promise<ManagedRecord[]>;
    markModerationState(uri: string, input: ManagedRecordModerationUpdate): Promise<ManagedRecord | null>;
  };
  delegatedRepoAuth: {
    upsert(record: Omit<DelegatedRepoAuthRecord, 'updatedAt'>): Promise<DelegatedRepoAuthRecord>;
    getByDid(did: string): Promise<DelegatedRepoAuthRecord | null>;
    deleteByDid(did: string): Promise<void>;
    revoke(did: string, reason?: string): Promise<DelegatedRepoAuthRecord | null>;
    noteValidation(
      did: string,
      input: { ok: boolean; error?: string; deleteAttempt?: boolean }
    ): Promise<DelegatedRepoAuthRecord | null>;
    list(): Promise<DelegatedRepoAuthRecord[]>;
  };
  adminModeration: {
    listHiddenSubjects(): Promise<HiddenSubjectRecord[]>;
    hideSubject(input: Omit<HiddenSubjectRecord, 'id' | 'hiddenAt'>): Promise<HiddenSubjectRecord>;
  };
  adminContent: {
    readGroupChatStore(): Promise<Record<string, StoredGroupChatMessage[]>>;
    writeGroupChatStore(store: Record<string, StoredGroupChatMessage[]>): Promise<void>;
    listGroupChatMessages(gameId: string): Promise<StoredGroupChatMessage[]>;
    upsertGroupChatMessage(
      gameId: string,
      message: StoredGroupChatMessage,
      maxMessages: number
    ): Promise<StoredGroupChatMessage>;
    deleteGroupChatMessage(gameId: string, messageId: string): Promise<boolean>;
    readLobbyStore(): Promise<StoredLobby[]>;
    writeLobbyStore(lobbies: StoredLobby[]): Promise<void>;
    upsertLobby(lobby: StoredLobby, maxLobbies: number): Promise<StoredLobby>;
    deleteLobby(lobbyKey: string): Promise<boolean>;
    deleteLobbyMessage(lobbyKey: string, messageId: string): Promise<boolean>;
    removeLobbyByUri(uri: string): Promise<boolean>;
  };
  moderation: {
    appendDecision(input: ModerationInput, decision: ModerationDecision): Promise<void>;
    createReport(
      report: Omit<ModerationReport, 'id' | 'status' | 'createdAt'>
    ): Promise<ModerationReport>;
    updateReportStatus(
      id: string,
      status: ModerationReport['status']
    ): Promise<ModerationReport | null>;
    listReports(limit?: number, cursor?: string | null): Promise<ModerationReport[]>;
    appendAudit(entry: Omit<ModerationAuditEntry, 'id' | 'createdAt'>): Promise<ModerationAuditEntry>;
    listAudit(limit?: number, cursor?: string | null): Promise<ModerationAuditEntry[]>;
    listActions(limit?: number): Promise<ModerationActionRecord[]>;
    createActionRecord(
      action: Omit<ModerationActionRecord, 'id' | 'createdAt'>
    ): Promise<ModerationActionRecord>;
  };
}
