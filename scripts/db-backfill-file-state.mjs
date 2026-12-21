import { readFile } from 'node:fs/promises';
import crypto from 'node:crypto';
import { join, resolve } from 'node:path';
import { Pool } from 'pg';
import { loadLocalEnv } from './load-env.mjs';

loadLocalEnv();

const DATABASE_URL = process.env.DATABASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!DATABASE_URL) {
  console.error('DATABASE_URL is required to backfill file state.');
  process.exit(1);
}

if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  console.error('SESSION_SECRET with at least 32 characters is required to backfill encrypted session state.');
  process.exit(1);
}

const workspaceRoot = resolve('.');
const svelteKitDir = join(workspaceRoot, '.svelte-kit');
const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: String(process.env.PGSSLMODE || process.env.POSTGRES_SSL || '').toLowerCase() === 'require'
    ? (
        String(process.env.POSTGRES_SSL_INSECURE_ALLOW || '').toLowerCase() === 'true'
          ? { rejectUnauthorized: false }
          : { rejectUnauthorized: true }
      )
    : undefined
});

async function readJson(fileName, fallback) {
  try {
    const raw = await readFile(join(svelteKitDir, fileName), 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function encryptJson(value) {
  const key = crypto.createHash('sha256').update(SESSION_SECRET).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(JSON.stringify(value), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();
  return {
    __encrypted_session: `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`
  };
}

function makeDecisionId(decision, index) {
  const stamp = String(decision.createdAt || '').replace(/[^a-zA-Z0-9]+/g, '_');
  return `decision_${decision.subjectType || 'unknown'}_${decision.subjectId || 'unknown'}_${stamp}_${index}`;
}

async function main() {
  const client = await pool.connect();
  try {
    const managedRecords = await readJson('skylog-managed-records.json', { records: [] });
    const delegatedRepoAuth = await readJson('skylog-delegated-repo-auth.json', { records: [] });
    const hiddenSubjects = await readJson('skylog-admin-moderation.json', { hiddenSubjects: [] });
    const groupChats = await readJson('skylog-group-chat.json', {});
    const lobbies = await readJson('skylog-lobbies.json', { lobbies: [] });
    const moderation = await readJson('skylog-moderation.json', {
      reports: [],
      actions: [],
      decisions: [],
      audit: []
    });

    await client.query('BEGIN');

    for (const record of managedRecords.records || []) {
      await client.query(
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
           moderation_state = EXCLUDED.moderation_state,
           deleted_at = EXCLUDED.deleted_at,
           deleted_by = EXCLUDED.deleted_by,
           deletion_path = EXCLUDED.deletion_path,
           deletion_error = EXCLUDED.deletion_error,
           last_moderated_at = EXCLUDED.last_moderated_at,
           created_at = EXCLUDED.created_at,
           updated_at = EXCLUDED.updated_at`,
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
          record.deletedAt || null,
          record.deletedBy || null,
          record.deletionPath || null,
          record.deletionError || null,
          record.lastModeratedAt || null,
          record.createdAt,
          record.updatedAt
        ]
      );
    }

    for (const record of delegatedRepoAuth.records || []) {
      await client.query(
        `INSERT INTO delegated_repo_auth (
           did, handle, pds, session, status, revoked_at, saved_at,
           last_validated_at, last_delete_attempt_at, last_delete_success_at,
           last_error, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10,
           $11, $12
         )
         ON CONFLICT (did) DO UPDATE SET
           handle = EXCLUDED.handle,
           pds = EXCLUDED.pds,
           session = EXCLUDED.session,
           status = EXCLUDED.status,
           revoked_at = EXCLUDED.revoked_at,
           saved_at = EXCLUDED.saved_at,
           last_validated_at = EXCLUDED.last_validated_at,
           last_delete_attempt_at = EXCLUDED.last_delete_attempt_at,
           last_delete_success_at = EXCLUDED.last_delete_success_at,
           last_error = EXCLUDED.last_error,
           updated_at = EXCLUDED.updated_at`,
        [
          record.did,
          record.handle,
          record.pds,
          encryptJson(record.session || {}),
          record.status,
          record.revokedAt || null,
          record.savedAt,
          record.lastValidatedAt || null,
          record.lastDeleteAttemptAt || null,
          record.lastDeleteSuccessAt || null,
          record.lastError || null,
          record.updatedAt
        ]
      );
    }

    for (const subject of hiddenSubjects.hiddenSubjects || []) {
      await client.query(
        `INSERT INTO hidden_subjects (id, subject_type, subject_id, note, hidden_at, hidden_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (subject_type, subject_id) DO UPDATE SET
           note = EXCLUDED.note,
           hidden_at = EXCLUDED.hidden_at,
           hidden_by = EXCLUDED.hidden_by`,
        [
          subject.id,
          subject.subjectType,
          subject.subjectId,
          subject.note || null,
          subject.hiddenAt,
          subject.hiddenBy
        ]
      );
    }

    for (const [gameId, messages] of Object.entries(groupChats)) {
      for (const message of messages) {
        await client.query(
          `INSERT INTO group_chat_messages (game_id, message_id, payload, created_at, updated_at)
           VALUES ($1, $2, $3, $4, NOW())
           ON CONFLICT (game_id, message_id) DO UPDATE SET
             payload = EXCLUDED.payload,
             updated_at = NOW()`,
          [gameId, String(message.id), message, message.timestamp || new Date().toISOString()]
        );
      }
    }

    for (const lobby of lobbies.lobbies || []) {
      const lobbyKey = String(lobby.uri || lobby.id || '');
      if (!lobbyKey) continue;
      await client.query(
        `INSERT INTO lobbies (lobby_key, payload, created_at, updated_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (lobby_key) DO UPDATE SET
           payload = EXCLUDED.payload,
           updated_at = EXCLUDED.updated_at`,
        [
          lobbyKey,
          lobby,
          lobby.createdAt || new Date().toISOString(),
          lobby.updatedAt || new Date().toISOString()
        ]
      );
    }

    for (const report of moderation.reports || []) {
      await client.query(
        `INSERT INTO moderation_reports (
           id, subject_type, subject_id, reported_user_did, reporter_did, reason,
           description, evidence, status, created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $10
         )
         ON CONFLICT (id) DO NOTHING`,
        [
          report.id,
          report.subjectType,
          report.subjectId,
          report.reportedUserDid || null,
          report.reporterDid || null,
          report.reason,
          report.description || null,
          report.evidence || {},
          report.status,
          report.createdAt
        ]
      );
    }

    for (const action of moderation.actions || []) {
      await client.query(
        `INSERT INTO moderation_actions (
           id, subject_type, subject_id, action_type, labels, moderator_did,
           notes, metadata, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9
         )
         ON CONFLICT (id) DO NOTHING`,
        [
          action.id,
          action.subjectType,
          action.subjectId,
          action.action,
          action.labels || [],
          action.moderatorDid || null,
          action.notes || null,
          action.metadata || {},
          action.createdAt
        ]
      );
    }

    for (const [index, decision] of (moderation.decisions || []).entries()) {
      await client.query(
        `INSERT INTO moderation_decisions (
           id, subject_type, subject_id, author_did, uri, text, links, metadata,
           action, labels, discoverability, reasons, spam_score, toxicity_score,
           requires_moderator_review, normalized_text, language, created_at
         ) VALUES (
           $1, $2, $3, NULL, NULL, NULL, '[]'::jsonb, '{}'::jsonb,
           $4, $5, $6, $7, $8, $9,
           $10, $11, $12, $13
         )
         ON CONFLICT (id) DO NOTHING`,
        [
          makeDecisionId(decision, index),
          decision.subjectType,
          decision.subjectId,
          decision.action,
          decision.labels || [],
          decision.discoverability || [],
          decision.reasons || [],
          decision.spamScore || 0,
          decision.toxicityScore || 0,
          Boolean(decision.requiresModeratorReview),
          decision.normalizedText || '',
          decision.language || 'und',
          decision.createdAt || new Date().toISOString()
        ]
      );
    }

    for (const entry of moderation.audit || []) {
      await client.query(
        `INSERT INTO moderation_audit (id, event_type, subject_type, subject_id, payload, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`,
        [
          entry.id,
          entry.eventType,
          entry.subjectType || null,
          entry.subjectId || null,
          entry.payload || {},
          entry.createdAt
        ]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
