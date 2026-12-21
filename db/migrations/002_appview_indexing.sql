-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Game Metadata Cache (IGDB)
CREATE TABLE IF NOT EXISTS game_cache (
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

CREATE INDEX IF NOT EXISTS idx_game_cache_title ON game_cache(title);

-- 3. Game Logs Index (Local replica of PDS records with denormalized fields)
CREATE TABLE IF NOT EXISTS game_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    did VARCHAR(255) NOT NULL,
    handle VARCHAR(255) NOT NULL,
    rkey VARCHAR(255) NOT NULL, -- ATProto record key
    game_id VARCHAR(255) NOT NULL REFERENCES game_cache(game_id),
    status VARCHAR(50) NOT NULL CHECK (status IN ('playing', 'completed', 'dropped', 'backlog', 'wishlist')),
    rating INTEGER CHECK (rating >= 1 AND rating <= 10),
    review TEXT,
    completion_date TIMESTAMP WITH TIME ZONE,
    post_uri VARCHAR(512), -- URI of the linked Bluesky post (if shared)
    hours_played INTEGER,
    platform VARCHAR(255),
    recommended BOOLEAN,
    difficulty VARCHAR(50),
    replay_count INTEGER,
    would_replay BOOLEAN,
    mood VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(did, rkey)
);

CREATE INDEX IF NOT EXISTS idx_game_logs_did ON game_logs(did);
CREATE INDEX IF NOT EXISTS idx_game_logs_game_id ON game_logs(game_id);
CREATE INDEX IF NOT EXISTS idx_game_logs_status ON game_logs(status);
CREATE INDEX IF NOT EXISTS idx_game_logs_created_at ON game_logs(created_at DESC);

-- 4. Follows (For generating "Friends Activity" feed locally)
CREATE TABLE IF NOT EXISTS follows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    follower_did VARCHAR(255) NOT NULL,
    followed_did VARCHAR(255) NOT NULL,
    followed_handle VARCHAR(255),
    followed_display_name VARCHAR(255),
    followed_avatar VARCHAR(512),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(follower_did, followed_did)
);

CREATE INDEX IF NOT EXISTS idx_follows_follower ON follows(follower_did);
