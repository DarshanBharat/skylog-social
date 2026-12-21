CREATE TABLE IF NOT EXISTS managed_records (
  uri TEXT PRIMARY KEY,
  cid TEXT,
  repo_did TEXT NOT NULL,
  collection TEXT NOT NULL,
  rkey TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  created_by_did TEXT NOT NULL,
  created_by_handle TEXT,
  created_via TEXT NOT NULL,
  record_value JSONB,
  moderation_state TEXT,
  deleted_at TIMESTAMPTZ,
  deleted_by TEXT,
  deletion_path TEXT,
  deletion_error TEXT,
  last_moderated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_managed_records_subject_type_updated_at
  ON managed_records(subject_type, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_managed_records_repo_did_updated_at
  ON managed_records(repo_did, updated_at DESC);

CREATE TABLE IF NOT EXISTS delegated_repo_auth (
  did TEXT PRIMARY KEY,
  handle TEXT NOT NULL,
  pds TEXT NOT NULL,
  session JSONB NOT NULL,
  status TEXT NOT NULL,
  revoked_at TIMESTAMPTZ,
  saved_at TIMESTAMPTZ NOT NULL,
  last_validated_at TIMESTAMPTZ,
  last_delete_attempt_at TIMESTAMPTZ,
  last_delete_success_at TIMESTAMPTZ,
  last_error TEXT,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_delegated_repo_auth_status_updated_at
  ON delegated_repo_auth(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS hidden_subjects (
  id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  note TEXT,
  hidden_at TIMESTAMPTZ NOT NULL,
  hidden_by TEXT NOT NULL,
  UNIQUE(subject_type, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_hidden_subjects_hidden_at
  ON hidden_subjects(hidden_at DESC);

CREATE TABLE IF NOT EXISTS group_chat_messages (
  game_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (game_id, message_id)
);

CREATE INDEX IF NOT EXISTS idx_group_chat_messages_game_id_created_at
  ON group_chat_messages(game_id, created_at DESC);

CREATE TABLE IF NOT EXISTS lobbies (
  lobby_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lobbies_updated_at
  ON lobbies(updated_at DESC);

CREATE TABLE IF NOT EXISTS moderation_reports (
  id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  reported_user_did TEXT,
  reporter_did TEXT,
  reason TEXT NOT NULL,
  description TEXT,
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_moderation_reports_created_at
  ON moderation_reports(created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_actions (
  id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  labels JSONB NOT NULL DEFAULT '[]'::jsonb,
  moderator_did TEXT,
  notes TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_moderation_actions_subject_id_created_at
  ON moderation_actions(subject_type, subject_id, created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_decisions (
  id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  author_did TEXT,
  uri TEXT,
  text TEXT,
  links JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  action TEXT NOT NULL,
  labels JSONB NOT NULL DEFAULT '[]'::jsonb,
  discoverability JSONB NOT NULL DEFAULT '[]'::jsonb,
  reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  spam_score DOUBLE PRECISION NOT NULL,
  toxicity_score DOUBLE PRECISION NOT NULL,
  requires_moderator_review BOOLEAN NOT NULL DEFAULT FALSE,
  normalized_text TEXT NOT NULL,
  language TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_moderation_decisions_subject_id_created_at
  ON moderation_decisions(subject_type, subject_id, created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_audit (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  subject_type TEXT,
  subject_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_moderation_audit_created_at
  ON moderation_audit(created_at DESC);
