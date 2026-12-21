CREATE INDEX IF NOT EXISTS idx_game_logs_did_created_at
  ON game_logs(did, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_game_logs_game_id_created_at
  ON game_logs(game_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_game_logs_status_created_at
  ON game_logs(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_follows_follower_followed
  ON follows(follower_did, followed_did);

CREATE INDEX IF NOT EXISTS idx_managed_records_moderation_updated_at
  ON managed_records(moderation_state, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_managed_records_collection_updated_at
  ON managed_records(collection, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_reports_status_created_at
  ON moderation_reports(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_audit_event_created_at
  ON moderation_audit(event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lobbies_created_at
  ON lobbies(created_at DESC);
