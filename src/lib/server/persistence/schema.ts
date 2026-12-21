import { pgTable, text, timestamp, boolean, jsonb } from 'drizzle-orm/pg-core';

export const gameLogs = pgTable('game_logs', {
  uri: text('uri').primaryKey(),
  cid: text('cid'),
  repoDid: text('repo_did').notNull(),
  collection: text('collection').notNull(),
  rkey: text('rkey').notNull(),
  subjectType: text('subject_type').notNull(),
  createdByDid: text('created_by_did').notNull(),
  createdByHandle: text('created_by_handle'),
  createdVia: text('created_via').notNull(),
  recordValue: jsonb('record_value'),
  moderationState: text('moderation_state'),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  deletedBy: text('deleted_by'),
  deletionPath: text('deletion_path'),
  deletionError: text('deletion_error'),
  lastModeratedAt: timestamp('last_moderated_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const delegatedRepoAuth = pgTable('delegated_repo_auth', {
  did: text('did').primaryKey(),
  handle: text('handle').notNull(),
  pds: text('pds').notNull(),
  session: jsonb('session'),
  status: text('status').notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  savedAt: timestamp('saved_at', { withTimezone: true }).notNull().defaultNow(),
  lastValidatedAt: timestamp('last_validated_at', { withTimezone: true }),
  lastDeleteAttemptAt: timestamp('last_delete_attempt_at', { withTimezone: true }),
  lastDeleteSuccessAt: timestamp('last_delete_success_at', { withTimezone: true }),
  lastError: text('last_error'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
