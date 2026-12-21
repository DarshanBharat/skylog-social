-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. OAuth Session Storage (For ATProto OAuth Client)
CREATE TABLE oauth_sessions (
    id VARCHAR(255) PRIMARY KEY,
    did VARCHAR(255) NOT NULL,
    session_data TEXT NOT NULL, -- Serialized session object
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Game Metadata Cache (IGDB)
CREATE TABLE game_cache (
    game_id VARCHAR(255) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    summary TEXT,
    cover_url VARCHAR(512),
    screenshot_urls TEXT[], -- Array of screenshot image URLs
    rating DECIMAL(5, 2), -- IGDB community rating
    platforms VARCHAR(255)[], -- Platforms (PC, PS5, Switch, etc.)
    genres VARCHAR(255)[],
    first_release_date TIMESTAMP WITH TIME ZONE,
    cached_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_game_cache_title ON game_cache(title);

-- 3. Game Logs Index (Local replica of PDS records)
CREATE TABLE game_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    did VARCHAR(255) NOT NULL,
    handle VARCHAR(255) NOT NULL,
    rkey VARCHAR(255) NOT NULL, -- ATProto record key
    game_id VARCHAR(255) NOT NULL REFERENCES game_cache(game_id),
    status VARCHAR(50) NOT NULL CHECK (status IN ('playing', 'completed', 'dropped', 'backlog')),
    rating INTEGER CHECK (rating >= 1 AND rating <= 10),
    review TEXT,
    completion_date TIMESTAMP WITH TIME ZONE,
    post_uri VARCHAR(512), -- URI of the linked Bluesky post (if shared)
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(did, rkey)
);

CREATE INDEX idx_game_logs_did ON game_logs(did);
CREATE INDEX idx_game_logs_game_id ON game_logs(game_id);
CREATE INDEX idx_game_logs_status ON game_logs(status);
CREATE INDEX idx_game_logs_created_at ON game_logs(created_at DESC);

-- 4. Follows (For generating "Friends Activity" feed)
CREATE TABLE follows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    follower_did VARCHAR(255) NOT NULL,
    followed_did VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(follower_did, followed_did)
);

CREATE INDEX idx_follows_follower ON follows(follower_did);

-- 5. Moderation Users
CREATE TABLE moderation_users (
    did VARCHAR(255) PRIMARY KEY,
    handle VARCHAR(255),
    display_name VARCHAR(255),
    role VARCHAR(50) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin', 'trust_safety')),
    trust_score NUMERIC(5, 2) NOT NULL DEFAULT 50.00,
    reputation_flags INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Reviews
CREATE TABLE reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    did VARCHAR(255) NOT NULL,
    game_id VARCHAR(255) NOT NULL REFERENCES game_cache(game_id),
    uri VARCHAR(512),
    rkey VARCHAR(255),
    title VARCHAR(255),
    body TEXT NOT NULL,
    spoiler_level VARCHAR(50) NOT NULL DEFAULT 'none' CHECK (spoiler_level IN ('none', 'spoiler', 'major-spoiler', 'ending-spoiler')),
    rating INTEGER CHECK (rating >= 1 AND rating <= 10),
    language_code VARCHAR(16),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_reviews_did_created_at ON reviews(did, created_at DESC);
CREATE INDEX idx_reviews_game_id_created_at ON reviews(game_id, created_at DESC);

-- 7. Groups
CREATE TABLE groups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_did VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    game_id VARCHAR(255),
    visibility VARCHAR(50) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private', 'invite_only')),
    slow_mode_seconds INTEGER NOT NULL DEFAULT 0,
    mention_cooldown_seconds INTEGER NOT NULL DEFAULT 0,
    link_restrictions VARCHAR(50) NOT NULL DEFAULT 'warn' CHECK (link_restrictions IN ('allow', 'warn', 'restrict')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. Group Memberships
CREATE TABLE group_memberships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    did VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'moderator', 'member')),
    state VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'muted', 'banned', 'left')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(group_id, did)
);

-- 9. Group Messages
CREATE TABLE group_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    did VARCHAR(255) NOT NULL,
    uri VARCHAR(512),
    rkey VARCHAR(255),
    body TEXT NOT NULL,
    parent_message_id UUID REFERENCES group_messages(id),
    language_code VARCHAR(16),
    moderation_status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'allowed', 'limited', 'hidden', 'rejected')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_group_messages_group_id_created_at ON group_messages(group_id, created_at DESC);

-- 10. Labels
CREATE TABLE moderation_labels (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subject_type VARCHAR(50) NOT NULL,
    subject_id VARCHAR(255) NOT NULL,
    label_key VARCHAR(100) NOT NULL,
    confidence NUMERIC(5, 4) NOT NULL DEFAULT 0,
    source VARCHAR(50) NOT NULL DEFAULT 'system' CHECK (source IN ('system', 'user_report', 'moderator', 'external_labeler')),
    author_did VARCHAR(255),
    reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_moderation_labels_subject ON moderation_labels(subject_type, subject_id);
CREATE INDEX idx_moderation_labels_key ON moderation_labels(label_key, created_at DESC);

-- 11. Reports
CREATE TABLE reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subject_type VARCHAR(50) NOT NULL,
    subject_id VARCHAR(255) NOT NULL,
    reporter_did VARCHAR(255),
    reported_user_did VARCHAR(255),
    reason VARCHAR(100) NOT NULL,
    description TEXT,
    evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'triaged', 'actioned', 'dismissed')),
    priority INTEGER NOT NULL DEFAULT 50,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_reports_status_priority ON reports(status, priority DESC, created_at ASC);

-- 12. Moderation Actions
CREATE TABLE moderation_actions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subject_type VARCHAR(50) NOT NULL,
    subject_id VARCHAR(255) NOT NULL,
    action_type VARCHAR(50) NOT NULL,
    moderator_did VARCHAR(255),
    notes TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_moderation_actions_subject ON moderation_actions(subject_type, subject_id, created_at DESC);

-- 13. Appeals
CREATE TABLE appeals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    moderation_action_id UUID REFERENCES moderation_actions(id) ON DELETE SET NULL,
    subject_type VARCHAR(50) NOT NULL,
    subject_id VARCHAR(255) NOT NULL,
    appellant_did VARCHAR(255) NOT NULL,
    evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'approved', 'rejected', 'restored')),
    resolution_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 14. User Blocks
CREATE TABLE user_blocks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    blocker_did VARCHAR(255) NOT NULL,
    blocked_did VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(blocker_did, blocked_did)
);

-- 15. User Mutes
CREATE TABLE user_mutes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    muter_did VARCHAR(255) NOT NULL,
    muted_did VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(muter_did, muted_did)
);

-- 16. Trust Scores
CREATE TABLE trust_scores (
    did VARCHAR(255) PRIMARY KEY,
    account_age_days INTEGER NOT NULL DEFAULT 0,
    approved_reports INTEGER NOT NULL DEFAULT 0,
    rejected_reports INTEGER NOT NULL DEFAULT 0,
    spam_events INTEGER NOT NULL DEFAULT 0,
    enforcement_events INTEGER NOT NULL DEFAULT 0,
    score NUMERIC(5, 2) NOT NULL DEFAULT 50.00,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 17. Rate Limits
CREATE TABLE rate_limits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    scope VARCHAR(100) NOT NULL,
    subject_key VARCHAR(255) NOT NULL,
    window_start TIMESTAMP WITH TIME ZONE NOT NULL,
    window_seconds INTEGER NOT NULL,
    hit_count INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(scope, subject_key, window_start)
);

-- 18. Audit Logs
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_did VARCHAR(255),
    event_type VARCHAR(100) NOT NULL,
    subject_type VARCHAR(50),
    subject_id VARCHAR(255),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_logs_event_type_created_at ON audit_logs(event_type, created_at DESC);
