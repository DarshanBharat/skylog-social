import type {
  ModerationActionRecord,
  ModerationAuditEntry,
  ModerationDecision,
  ModerationInput,
  ModerationLabelKey,
  ModerationReport
} from '$lib/moderation/types';
import type { ServerPersistence } from './contracts';
import { decryptJson, encryptJson } from '$lib/server/crypto';
import { makeId } from './ids';
import {
  type DelegatedRepoAuthRecord,
  getLobbyKey,
  type HiddenSubjectRecord,
  type ManagedRecord,
  type ManagedRecordModerationUpdate,
  type StoredGroupChatMessage,
  type StoredLobby
} from './models';
import { queryRows, toIsoString, withTransaction } from './postgres';

type ManagedRecordRow = {
  uri: string;
  cid: string | null;
  repo_did: string;
  collection: string;
  rkey: string;
  subject_type: ManagedRecord['subjectType'];
  created_by_did: string;
  created_by_handle: string | null;
  created_via: ManagedRecord['createdVia'];
  record_value: Record<string, unknown> | null;
  moderation_state: ManagedRecord['moderationState'] | null;
  deleted_at: Date | string | null;
  deleted_by: string | null;
  deletion_path: string | null;
  deletion_error: string | null;
  last_moderated_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

type DelegatedRepoAuthRow = {
  did: string;
  handle: string;
  pds: string;
  session: Record<string, unknown> | null;
  status: DelegatedRepoAuthRecord['status'];
  revoked_at: Date | string | null;
  saved_at: Date | string;
  last_validated_at: Date | string | null;
  last_delete_attempt_at: Date | string | null;
  last_delete_success_at: Date | string | null;
  last_error: string | null;
  updated_at: Date | string;
};

type EncryptedSessionPayload = {
  __encrypted_session: string;
};

type HiddenSubjectRow = {
  id: string;
  subject_type: HiddenSubjectRecord['subjectType'];
  subject_id: string;
  note: string | null;
  hidden_at: Date | string;
  hidden_by: string;
};

type GroupChatRow = {
  game_id: string;
  message_id: string;
  payload: StoredGroupChatMessage;
  created_at: Date | string;
};

type LobbyRow = {
  lobby_key: string;
  payload: StoredLobby;
  updated_at: Date | string;
};

type ModerationReportRow = {
  id: string;
  subject_type: ModerationReport['subjectType'];
  subject_id: string;
  reported_user_did: string | null;
  reporter_did: string | null;
  reason: ModerationReport['reason'];
  description: string | null;
  evidence: Record<string, unknown> | null;
  status: ModerationReport['status'];
  created_at: Date | string;
};

type ModerationActionRow = {
  id: string;
  subject_type: ModerationActionRecord['subjectType'];
  subject_id: string;
  action_type: ModerationActionRecord['action'];
  labels: string[] | null;
  moderator_did: string | null;
  notes: string | null;
  metadata: Record<string, unknown> | null;
  created_at: Date | string;
};

type ModerationAuditRow = {
  id: string;
  event_type: ModerationAuditEntry['eventType'];
  subject_type: ModerationAuditEntry['subjectType'] | null;
  subject_id: string | null;
  payload: Record<string, unknown> | null;
  created_at: Date | string;
};

function parseDateValue(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value : null;
  }

  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
  }

  return null;
}

function parseDateFromMessageId(id: unknown): Date | null {
  const match = String(id || '').match(/\d{12,14}/);
  if (!match) return null;

  const ms = Number(match[0]);
  if (!Number.isSafeInteger(ms) || ms < 1_000_000_000_000 || ms > 3_000_000_000_000) {
    return null;
  }

  return parseDateValue(ms);
}

function getGroupMessageCreatedDate(message: StoredGroupChatMessage) {
  return (
    parseDateValue(message.createdAt) ||
    parseDateValue(message.timestamp) ||
    parseDateFromMessageId(message.id) ||
    new Date()
  );
}

function getLobbyCreatedDate(lobby: StoredLobby) {
  return (
    parseDateValue(lobby.createdAt) ||
    parseDateValue(lobby.updatedAt) ||
    parseDateFromMessageId(lobby.id) ||
    new Date()
  );
}

function mapManagedRecord(row: ManagedRecordRow): ManagedRecord {
  return {
    uri: row.uri,
    cid: row.cid || undefined,
    repoDid: row.repo_did,
    collection: row.collection,
    rkey: row.rkey,
    subjectType: row.subject_type,
    createdByDid: row.created_by_did,
    createdByHandle: row.created_by_handle || undefined,
    createdVia: row.created_via,
    recordValue: row.record_value || undefined,
    moderationState: row.moderation_state || undefined,
    deletedAt: toIsoString(row.deleted_at),
    deletedBy: row.deleted_by || undefined,
    deletionPath: row.deletion_path || undefined,
    deletionError: row.deletion_error || undefined,
    lastModeratedAt: toIsoString(row.last_moderated_at),
    createdAt: toIsoString(row.created_at) || new Date().toISOString(),
    updatedAt: toIsoString(row.updated_at) || new Date().toISOString()
  };
}

function mapDelegatedRepoAuth(row: DelegatedRepoAuthRow): DelegatedRepoAuthRecord {
  return {
    did: row.did,
    handle: row.handle,
    pds: row.pds,
    session: deserializeDelegatedSession(row.session),
    status: row.status,
    revokedAt: toIsoString(row.revoked_at),
    savedAt: toIsoString(row.saved_at) || new Date().toISOString(),
    lastValidatedAt: toIsoString(row.last_validated_at),
    lastDeleteAttemptAt: toIsoString(row.last_delete_attempt_at),
    lastDeleteSuccessAt: toIsoString(row.last_delete_success_at),
    lastError: row.last_error || undefined,
    updatedAt: toIsoString(row.updated_at) || new Date().toISOString()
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

function mapHiddenSubject(row: HiddenSubjectRow): HiddenSubjectRecord {
  return {
    id: row.id,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    note: row.note || undefined,
    hiddenAt: toIsoString(row.hidden_at) || new Date().toISOString(),
    hiddenBy: row.hidden_by
  };
}

function mapModerationReport(row: ModerationReportRow): ModerationReport {
  return {
    id: row.id,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    reportedUserDid: row.reported_user_did || undefined,
    reporterDid: row.reporter_did || undefined,
    reason: row.reason,
    description: row.description || undefined,
    evidence: row.evidence || undefined,
    status: row.status,
    createdAt: toIsoString(row.created_at) || new Date().toISOString()
  };
}

function mapModerationAction(row: ModerationActionRow): ModerationActionRecord {
  return {
    id: row.id,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    action: row.action_type,
    labels: Array.isArray(row.labels) ? (row.labels as ModerationLabelKey[]) : [],
    moderatorDid: row.moderator_did || undefined,
    notes: row.notes || undefined,
    metadata: row.metadata || undefined,
    createdAt: toIsoString(row.created_at) || new Date().toISOString()
  };
}

function mapModerationAudit(row: ModerationAuditRow): ModerationAuditEntry {
  return {
    id: row.id,
    eventType: row.event_type,
    subjectType: row.subject_type || undefined,
    subjectId: row.subject_id || undefined,
    payload: row.payload || {},
    createdAt: toIsoString(row.created_at) || new Date().toISOString()
  };
}

async function indexGameLog(record: ManagedRecord) {
  if (record.deletedAt || (record.moderationState && record.moderationState !== 'active')) {
    await queryRows('DELETE FROM game_logs WHERE did = $1 AND rkey = $2', [record.repoDid, record.rkey]);
    return;
  }

  if (record.subjectType !== 'game_log' || record.collection !== 'social.skylog.game.log') {
    return;
  }

  const value = record.recordValue || {};
  let gameId = String(value.gameId || '').trim();
  if (!gameId) return;
  if (!gameId.startsWith('igdb-') && !gameId.startsWith('rawg-')) {
    gameId = `igdb-${gameId}`;
  }

  const title = String(value.gameTitle || 'Tracked Game');
  const coverUrl = typeof value.gamePoster === 'string' ? value.gamePoster : null;

  await queryRows(`
    INSERT INTO game_cache (game_id, title, cover_url)
    VALUES ($1, $2, $3)
    ON CONFLICT (game_id) DO UPDATE SET
      title = EXCLUDED.title,
      cover_url = COALESCE(EXCLUDED.cover_url, game_cache.cover_url)
  `, [gameId, title, coverUrl]);

  const rawStatus = String(value.status || 'completed').toLowerCase();
  const status = ['playing', 'completed', 'dropped', 'backlog', 'wishlist'].includes(rawStatus)
    ? rawStatus
    : 'completed';

  const rating = typeof value.rating === 'number' ? value.rating : null;
  const review = typeof value.review === 'string' ? value.review : null;
  const rawDate = (value.completionDate || value.endDate) as string | number | Date | undefined;
  const completionDate = rawDate ? new Date(rawDate) : null;
  const postUri = typeof value.postUri === 'string' ? value.postUri : (typeof value.blueskyPostUri === 'string' ? value.blueskyPostUri : null);
  const hoursPlayed = typeof value.hoursPlayed === 'number' ? value.hoursPlayed : null;
  const platform = typeof value.platform === 'string' ? value.platform : null;
  const recommended = typeof value.recommended === 'boolean' ? value.recommended : null;
  const difficulty = typeof value.difficulty === 'string' ? value.difficulty : null;
  const replayCount = typeof value.replayCount === 'number' ? value.replayCount : null;
  const wouldReplay = typeof value.wouldReplay === 'boolean' ? value.wouldReplay : null;
  const mood = typeof value.mood === 'string' ? value.mood : null;
  const createdAt = record.createdAt ? new Date(record.createdAt) : new Date();

  await queryRows(`
    INSERT INTO game_logs (
      did, handle, rkey, game_id, status, rating, review, completion_date, post_uri,
      hours_played, platform, recommended, difficulty, replay_count, would_replay, mood,
      created_at, updated_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW())
    ON CONFLICT (did, rkey) DO UPDATE SET
      handle = EXCLUDED.handle,
      game_id = EXCLUDED.game_id,
      status = EXCLUDED.status,
      rating = EXCLUDED.rating,
      review = EXCLUDED.review,
      completion_date = EXCLUDED.completion_date,
      post_uri = EXCLUDED.post_uri,
      hours_played = EXCLUDED.hours_played,
      platform = EXCLUDED.platform,
      recommended = EXCLUDED.recommended,
      difficulty = EXCLUDED.difficulty,
      replay_count = EXCLUDED.replay_count,
      would_replay = EXCLUDED.would_replay,
      mood = EXCLUDED.mood,
      updated_at = NOW()
  `, [
    record.repoDid,
    record.createdByHandle || 'unknown-user',
    record.rkey,
    gameId,
    status,
    rating,
    review,
    completionDate,
    postUri,
    hoursPlayed,
    platform,
    recommended,
    difficulty,
    replayCount,
    wouldReplay,
    mood,
    createdAt
  ]);
}

export function createPostgresPersistence(): ServerPersistence {
  const adminContent: ServerPersistence['adminContent'] = {
    async readGroupChatStore() {
      const rows = await queryRows<GroupChatRow>(
        `SELECT game_id, message_id, payload, created_at
         FROM group_chat_messages
         ORDER BY created_at ASC`
      );
      const store: Record<string, StoredGroupChatMessage[]> = {};
      for (const row of rows) {
        const gameId = row.game_id;
        store[gameId] ||= [];
        store[gameId].push({
          ...row.payload,
          createdAt: row.payload.createdAt || toIsoString(row.created_at)
        });
      }
      return store;
    },
    async writeGroupChatStore(store) {
      await withTransaction(async (client) => {
        await client.query('DELETE FROM group_chat_messages');
        for (const [gameId, messages] of Object.entries(store)) {
          for (const message of messages) {
            await client.query(
              `INSERT INTO group_chat_messages (game_id, message_id, payload, created_at, updated_at)
               VALUES ($1, $2, $3, $4, $5)`,
              [
                gameId,
                String(message.id),
                message,
                getGroupMessageCreatedDate(message),
                new Date()
              ]
            );
          }
        }
      });
    },
    async listGroupChatMessages(gameId) {
      const rows = await queryRows<GroupChatRow>(
        `SELECT game_id, message_id, payload, created_at
         FROM group_chat_messages
         WHERE game_id = $1
         ORDER BY created_at ASC`,
        [gameId]
      );
      return rows.map((row: GroupChatRow) => ({
        ...row.payload,
        createdAt: row.payload.createdAt || toIsoString(row.created_at)
      }));
    },
    async upsertGroupChatMessage(gameId, message, maxMessages) {
      await queryRows(
        `INSERT INTO group_chat_messages (game_id, message_id, payload, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (game_id, message_id) DO UPDATE SET
           payload = EXCLUDED.payload,
           updated_at = EXCLUDED.updated_at`,
        [
          gameId,
          String(message.id),
          message,
          getGroupMessageCreatedDate(message),
          new Date()
        ]
      );

      // Prune old messages beyond limit in a single background query
      await queryRows(
        `DELETE FROM group_chat_messages
         WHERE game_id = $1
           AND message_id NOT IN (
             SELECT message_id
             FROM group_chat_messages
             WHERE game_id = $1
             ORDER BY created_at DESC, message_id DESC
             LIMIT $2
           )`,
        [gameId, maxMessages]
      );

      return message;
    },
    async deleteGroupChatMessage(gameId, messageId) {
      const result = await queryRows<{ message_id: string }>(
        `DELETE FROM group_chat_messages
         WHERE game_id = $1 AND message_id = $2
         RETURNING message_id`,
        [gameId, messageId]
      );
      return result.length > 0;
    },
    async readLobbyStore() {
      const rows = await queryRows<LobbyRow>(
        `SELECT lobby_key, payload, updated_at
         FROM lobbies
         ORDER BY updated_at DESC`
      );
      return rows.map((row: LobbyRow) => row.payload);
    },
    async writeLobbyStore(lobbies) {
      await withTransaction(async (client) => {
        await client.query('DELETE FROM lobbies');
        for (const lobby of lobbies) {
          await client.query(
            `INSERT INTO lobbies (lobby_key, payload, created_at, updated_at)
             VALUES ($1, $2, $3, $4)`,
            [
              getLobbyKey(lobby),
              lobby,
              getLobbyCreatedDate(lobby),
              parseDateValue(lobby.updatedAt) || new Date()
            ]
          );
        }
      });
    },
    async upsertLobby(lobby, maxLobbies) {
      const key = getLobbyKey(lobby);
      const now = new Date().toISOString();
      
      await withTransaction(async (client) => {
        // Fetch existing payload if any to merge properly
        const res = await client.query<{ payload: StoredLobby }>(
          'SELECT payload FROM lobbies WHERE lobby_key = $1 LIMIT 1',
          [key]
        );
        const existing = res.rows[0]?.payload;
        const nextLobby: StoredLobby = {
          ...existing,
          ...lobby,
          createdAt: existing?.createdAt || lobby.createdAt || now,
          updatedAt: now
        };

        await client.query(
          `INSERT INTO lobbies (lobby_key, payload, created_at, updated_at)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (lobby_key) DO UPDATE SET
             payload = EXCLUDED.payload,
             updated_at = EXCLUDED.updated_at`,
          [
            key,
            nextLobby,
            getLobbyCreatedDate(nextLobby),
            new Date(now)
          ]
        );

        // Prune lobbies over the maximum size limit
        await client.query(
          `DELETE FROM lobbies
           WHERE lobby_key NOT IN (
             SELECT lobby_key
             FROM lobbies
             ORDER BY updated_at DESC, lobby_key DESC
             LIMIT $1
           )`,
          [maxLobbies]
        );
      });

      // Fetch the lobby state back to maintain interface contract
      const rows = await queryRows<{ payload: StoredLobby }>(
        'SELECT payload FROM lobbies WHERE lobby_key = $1 LIMIT 1',
        [key]
      );
      return rows[0]?.payload || lobby;
    },
    async deleteLobby(lobbyKey) {
      const result = await queryRows<{ lobby_key: string }>(
        `DELETE FROM lobbies
         WHERE lobby_key = $1
         RETURNING lobby_key`,
        [lobbyKey]
      );
      return result.length > 0;
    },
    async deleteLobbyMessage(lobbyKey, messageId) {
      const result = await queryRows<{ payload: StoredLobby }>(
        'SELECT payload FROM lobbies WHERE lobby_key = $1 LIMIT 1',
        [lobbyKey]
      );
      if (result.length === 0) return false;
      const lobby = result[0].payload;
      const currentMessages = Array.isArray(lobby.lobbyChat) ? lobby.lobbyChat : [];
      const nextMessages = currentMessages.filter((message) => String(message.id) !== messageId);
      if (currentMessages.length === nextMessages.length) return false;

      const nextLobby = {
        ...lobby,
        lobbyChat: nextMessages,
        updatedAt: new Date().toISOString()
      };

      await queryRows(
        `UPDATE lobbies
         SET payload = $2, updated_at = NOW()
         WHERE lobby_key = $1`,
        [lobbyKey, nextLobby]
      );
      return true;
    },
    async removeLobbyByUri(uri) {
      const result = await queryRows<{ lobby_key: string }>(
        `DELETE FROM lobbies
         WHERE payload->>'uri' = $1
         RETURNING lobby_key`,
        [uri]
      );
      return result.length > 0;
    }
  };

  return {
    managedRecords: {
      async upsert(record) {
        const rows = await queryRows<ManagedRecordRow>(
          `INSERT INTO managed_records (
             uri, cid, repo_did, collection, rkey, subject_type, created_by_did,
             created_by_handle, created_via, record_value, moderation_state, deleted_at,
             deleted_by, deletion_path, deletion_error, last_moderated_at, created_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7,
             $8, $9, $10, $11, $12,
             $13, $14, $15, $16, $17, $18
           )
           ON CONFLICT (uri) DO UPDATE SET
             cid = EXCLUDED.cid,
             repo_did = EXCLUDED.repo_did,
             collection = EXCLUDED.collection,
             rkey = EXCLUDED.rkey,
             subject_type = EXCLUDED.subject_type,
             created_by_did = EXCLUDED.created_by_did,
             created_by_handle = EXCLUDED.created_by_handle,
             created_via = EXCLUDED.created_via,
             record_value = EXCLUDED.record_value,
             moderation_state = COALESCE(managed_records.moderation_state, EXCLUDED.moderation_state),
             deleted_at = managed_records.deleted_at,
             deleted_by = managed_records.deleted_by,
             deletion_path = managed_records.deletion_path,
             deletion_error = managed_records.deletion_error,
             last_moderated_at = managed_records.last_moderated_at,
             created_at = EXCLUDED.created_at,
             updated_at = EXCLUDED.updated_at
           RETURNING *`,
          [
            record.uri,
            record.cid || null,
            record.repoDid,
            record.collection,
            record.rkey,
            record.subjectType,
            record.createdByDid,
            record.createdByHandle || null,
            record.createdVia,
            record.recordValue || null,
            record.moderationState || null,
            record.deletedAt ? new Date(record.deletedAt) : null,
            record.deletedBy || null,
            record.deletionPath || null,
            record.deletionError || null,
            record.lastModeratedAt ? new Date(record.lastModeratedAt) : null,
            new Date(record.createdAt),
            new Date(record.updatedAt)
          ]
        );
        const mapped = mapManagedRecord(rows[0]);
        await indexGameLog(mapped);
        return mapped;
      },
      async getByUri(uri) {
        const rows = await queryRows<ManagedRecordRow>(
          'SELECT * FROM managed_records WHERE uri = $1 LIMIT 1',
          [uri]
        );
        return rows[0] ? mapManagedRecord(rows[0]) : null;
      },
      async list(limit = 100) {
        const rows = await queryRows<ManagedRecordRow>(
          `SELECT *
           FROM managed_records
           ORDER BY updated_at DESC
           LIMIT $1`,
          [limit]
        );
        return rows.map(mapManagedRecord);
      },
      async markModerationState(uri, input) {
        const now = new Date().toISOString();
        const rows = await queryRows<ManagedRecordRow>(
          `UPDATE managed_records
           SET moderation_state = $2,
               deleted_at = CASE WHEN $2 = 'deleted' THEN $3 ELSE deleted_at END,
               deleted_by = COALESCE($4, deleted_by),
               deletion_path = COALESCE($5, deletion_path),
               deletion_error = $6,
               last_moderated_at = $3,
               updated_at = $3
           WHERE uri = $1
           RETURNING *`,
          [
            uri,
            input.moderationState,
            new Date(now),
            input.deletedBy || null,
            input.deletionPath || null,
            input.deletionError || null
          ]
        );
        const mapped = rows[0] ? mapManagedRecord(rows[0]) : null;
        if (mapped) {
          await indexGameLog(mapped);
        }
        return mapped;
      }
    },
    delegatedRepoAuth: {
      async upsert(record) {
        const now = new Date().toISOString();
        const rows = await queryRows<DelegatedRepoAuthRow>(
          `INSERT INTO delegated_repo_auth (
             did, handle, pds, session, status, revoked_at, saved_at,
             last_validated_at, last_delete_attempt_at, last_delete_success_at,
             last_error, updated_at
           ) VALUES (
             $1, $2, $3, $4, 'active', NULL, $5,
             $6, $7, $8,
             $9, $10
           )
           ON CONFLICT (did) DO UPDATE SET
             handle = EXCLUDED.handle,
             pds = EXCLUDED.pds,
             session = EXCLUDED.session,
             status = 'active',
             revoked_at = NULL,
             saved_at = EXCLUDED.saved_at,
             last_validated_at = EXCLUDED.last_validated_at,
             last_delete_attempt_at = EXCLUDED.last_delete_attempt_at,
             last_delete_success_at = EXCLUDED.last_delete_success_at,
             last_error = EXCLUDED.last_error,
             updated_at = EXCLUDED.updated_at
           RETURNING *`,
          [
            record.did,
            record.handle,
            record.pds,
            serializeDelegatedSession(record.session),
            new Date(record.savedAt),
            record.lastValidatedAt ? new Date(record.lastValidatedAt) : null,
            record.lastDeleteAttemptAt ? new Date(record.lastDeleteAttemptAt) : null,
            record.lastDeleteSuccessAt ? new Date(record.lastDeleteSuccessAt) : null,
            record.lastError || null,
            new Date(now)
          ]
        );
        return mapDelegatedRepoAuth(rows[0]);
      },
      async getByDid(did) {
        const rows = await queryRows<DelegatedRepoAuthRow>(
          'SELECT * FROM delegated_repo_auth WHERE did = $1 LIMIT 1',
          [did]
        );
        return rows[0] ? mapDelegatedRepoAuth(rows[0]) : null;
      },
      async deleteByDid(did) {
        await queryRows('DELETE FROM delegated_repo_auth WHERE did = $1', [did]);
      },
      async revoke(did, reason) {
        const rows = await queryRows<DelegatedRepoAuthRow>(
          `UPDATE delegated_repo_auth
           SET status = 'revoked',
               revoked_at = NOW(),
               last_error = COALESCE($2, last_error),
               updated_at = NOW()
           WHERE did = $1
           RETURNING *`,
          [did, reason || null]
        );
        return rows[0] ? mapDelegatedRepoAuth(rows[0]) : null;
      },
      async noteValidation(did, input) {
        const rows = await queryRows<DelegatedRepoAuthRow>(
          `UPDATE delegated_repo_auth
           SET last_validated_at = NOW(),
               last_delete_attempt_at = CASE WHEN $2 THEN NOW() ELSE last_delete_attempt_at END,
               last_delete_success_at = CASE WHEN $2 AND $3 THEN NOW() ELSE last_delete_success_at END,
               last_error = CASE WHEN $3 THEN NULL ELSE COALESCE($4, last_error) END,
               updated_at = NOW()
           WHERE did = $1
           RETURNING *`,
          [did, Boolean(input.deleteAttempt), Boolean(input.ok), input.error || null]
        );
        return rows[0] ? mapDelegatedRepoAuth(rows[0]) : null;
      },
      async list() {
        const rows = await queryRows<DelegatedRepoAuthRow>(
          `SELECT *
           FROM delegated_repo_auth
           ORDER BY updated_at DESC`
        );
        return rows.map(mapDelegatedRepoAuth);
      }
    },
    adminModeration: {
      async listHiddenSubjects() {
        const rows = await queryRows<HiddenSubjectRow>(
          `SELECT *
           FROM hidden_subjects
           ORDER BY hidden_at DESC`
        );
        return rows.map(mapHiddenSubject);
      },
      async hideSubject(input) {
        const rows = await queryRows<HiddenSubjectRow>(
          `INSERT INTO hidden_subjects (id, subject_type, subject_id, note, hidden_at, hidden_by)
           VALUES ($1, $2, $3, $4, NOW(), $5)
           ON CONFLICT (subject_type, subject_id) DO UPDATE SET
             note = EXCLUDED.note,
             hidden_at = NOW(),
             hidden_by = EXCLUDED.hidden_by
           RETURNING *`,
          [makeId('hidden'), input.subjectType, input.subjectId, input.note || null, input.hiddenBy]
        );
        return mapHiddenSubject(rows[0]);
      }
    },
    adminContent,
    moderation: {
      async appendDecision(input, decision) {
        const now = new Date().toISOString();
        await withTransaction(async (client) => {
          await client.query(
            `INSERT INTO moderation_decisions (
               id, subject_type, subject_id, author_did, uri, text, links, metadata,
               action, labels, discoverability, reasons, spam_score, toxicity_score,
               requires_moderator_review, normalized_text, language, created_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, $8,
               $9, $10, $11, $12, $13, $14,
               $15, $16, $17, $18
             )`,
            [
              makeId('decision'),
              input.subjectType,
              input.subjectId,
              input.authorDid || null,
              input.uri || null,
              input.text || null,
              input.links || [],
              input.metadata || null,
              decision.action,
              decision.labels,
              decision.discoverability,
              decision.reasons,
              decision.spamScore,
              decision.toxicityScore,
              decision.requiresModeratorReview,
              decision.normalizedText,
              decision.language,
              new Date(now)
            ]
          );
          await client.query(
            `INSERT INTO moderation_audit (
               id, event_type, subject_type, subject_id, payload, created_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6
             )`,
            [
              makeId('audit'),
              'pipeline_decision',
              input.subjectType,
              input.subjectId,
              {
                action: decision.action,
                labels: decision.labels.map((label) => label.key),
                spamScore: decision.spamScore,
                toxicityScore: decision.toxicityScore
              },
              new Date(now)
            ]
          );
        });
      },
      async createReport(report) {
        const rows = await queryRows<ModerationReportRow>(
          `INSERT INTO moderation_reports (
             id, subject_type, subject_id, reported_user_did, reporter_did, reason,
             description, evidence, status, created_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, 'open', NOW(), NOW()
           )
           RETURNING *`,
          [
            makeId('report'),
            report.subjectType,
            report.subjectId,
            report.reportedUserDid || null,
            report.reporterDid || null,
            report.reason,
            report.description || null,
            report.evidence || {}
          ]
        );
        await queryRows(
          `INSERT INTO moderation_audit (
             id, event_type, subject_type, subject_id, payload, created_at
           ) VALUES ($1, $2, $3, $4, $5, NOW())`,
          [
            makeId('audit'),
            'report_created',
            report.subjectType,
            report.subjectId,
            rows[0]
          ]
        );
        return mapModerationReport(rows[0]);
      },
      async listReports(limit = 100, cursor = null) {
        let sql = 'SELECT * FROM moderation_reports';
        const params: any[] = [];
        if (cursor) {
          sql += ' WHERE created_at < $1';
          params.push(new Date(cursor));
        }
        sql += ` ORDER BY created_at DESC LIMIT $${params.length + 1}`;
        params.push(limit);

        const rows = await queryRows<ModerationReportRow>(sql, params);
        return rows.map(mapModerationReport);
      },
      async appendAudit(entry) {
        const rows = await queryRows<ModerationAuditRow>(
          `INSERT INTO moderation_audit (
             id, event_type, subject_type, subject_id, payload, created_at
           ) VALUES ($1, $2, $3, $4, $5, NOW())
           RETURNING *`,
          [
            makeId('audit'),
            entry.eventType,
            entry.subjectType || null,
            entry.subjectId || null,
            entry.payload || {}
          ]
        );
        return mapModerationAudit(rows[0]);
      },
      async updateReportStatus(id, status) {
        const rows = await queryRows<ModerationReportRow>(
          `UPDATE moderation_reports
           SET status = $2, updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [id, status]
        );
        if (!rows[0]) return null;
        await queryRows(
          `INSERT INTO moderation_audit (
             id, event_type, subject_type, subject_id, payload, created_at
           ) VALUES ($1, $2, $3, $4, $5, NOW())`,
          [
            makeId('audit'),
            'action_created',
            rows[0].subject_type,
            rows[0].subject_id,
            { reportId: id, status }
          ]
        );
        return mapModerationReport(rows[0]);
      },
      async listAudit(limit = 100, cursor = null) {
        let sql = 'SELECT * FROM moderation_audit';
        const params: any[] = [];
        if (cursor) {
          sql += ' WHERE created_at < $1';
          params.push(new Date(cursor));
        }
        sql += ` ORDER BY created_at DESC LIMIT $${params.length + 1}`;
        params.push(limit);

        const rows = await queryRows<ModerationAuditRow>(sql, params);
        return rows.map(mapModerationAudit);
      },
      async listActions(limit = 100) {
        const rows = await queryRows<ModerationActionRow>(
          `SELECT *
           FROM moderation_actions
           ORDER BY created_at DESC
           LIMIT $1`,
          [limit]
        );
        return rows.map(mapModerationAction);
      },
      async createActionRecord(action) {
        const rows = await queryRows<ModerationActionRow>(
          `INSERT INTO moderation_actions (
             id, subject_type, subject_id, action_type, labels, moderator_did,
             notes, metadata, created_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, NOW()
           )
           RETURNING *`,
          [
            makeId('action'),
            action.subjectType,
            action.subjectId,
            action.action,
            action.labels,
            action.moderatorDid || null,
            action.notes || null,
            action.metadata || {}
          ]
        );
        await queryRows(
          `INSERT INTO moderation_audit (
             id, event_type, subject_type, subject_id, payload, created_at
           ) VALUES ($1, $2, $3, $4, $5, NOW())`,
          [
            makeId('audit'),
            'action_created',
            action.subjectType,
            action.subjectId,
            rows[0]
          ]
        );
        return mapModerationAction(rows[0]);
      }
    }
  };
}
