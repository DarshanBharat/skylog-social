CREATE INDEX IF NOT EXISTS idx_managed_records_repo_collection_rkey
  ON managed_records(repo_did, collection, rkey)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_managed_records_active_reviews_created_at
  ON managed_records(created_at DESC)
  WHERE deleted_at IS NULL
    AND (moderation_state IS NULL OR moderation_state = 'active')
    AND (subject_type = 'review' OR collection = 'social.skylog.review');

CREATE INDEX IF NOT EXISTS idx_managed_records_active_review_game_created_at
  ON managed_records (
    (
      CASE
        WHEN record_value->>'gameId' LIKE 'igdb-%'
          OR record_value->>'gameId' LIKE 'rawg-%'
          THEN record_value->>'gameId'
        ELSE 'igdb-' || (record_value->>'gameId')
      END
    ),
    created_at DESC
  )
  WHERE deleted_at IS NULL
    AND (moderation_state IS NULL OR moderation_state = 'active')
    AND (subject_type = 'review' OR collection = 'social.skylog.review')
    AND COALESCE(record_value->>'gameId', '') <> '';

CREATE INDEX IF NOT EXISTS idx_follows_follower_handle
  ON follows(follower_did, followed_handle);
