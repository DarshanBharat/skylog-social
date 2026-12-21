import { Pool } from 'pg';
import { loadLocalEnv } from './load-env.mjs';

loadLocalEnv();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('DATABASE_URL is required to run backfill.');
  process.exit(1);
}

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

async function main() {
  const client = await pool.connect();
  try {
    const res = await client.query(`
      SELECT uri, repo_did, collection, rkey, subject_type, created_by_handle, record_value, created_at, moderation_state, deleted_at
      FROM managed_records
      WHERE subject_type = 'game_log'
    `);

    console.log(`Found ${res.rows.length} game logs to backfill...`);

    for (const record of res.rows) {
      if (record.deleted_at || (record.moderation_state && record.moderation_state !== 'active')) {
        continue;
      }

      const value = record.record_value || {};
      let gameId = String(value.gameId || '').trim();
      if (!gameId) continue;
      if (!gameId.startsWith('igdb-') && !gameId.startsWith('rawg-')) {
        gameId = `igdb-${gameId}`;
      }

      const title = String(value.gameTitle || 'Tracked Game');
      const coverUrl = typeof value.gamePoster === 'string' ? value.gamePoster : null;

      // 1. Upsert into game_cache
      await client.query(`
        INSERT INTO game_cache (game_id, title, cover_url)
        VALUES ($1, $2, $3)
        ON CONFLICT (game_id) DO UPDATE SET
          title = EXCLUDED.title,
          cover_url = COALESCE(EXCLUDED.cover_url, game_cache.cover_url)
      `, [gameId, title, coverUrl]);

      // 2. Upsert into game_logs
      const rawStatus = String(value.status || 'completed').toLowerCase();
      const status = ['playing', 'completed', 'dropped', 'backlog', 'wishlist'].includes(rawStatus)
        ? rawStatus
        : 'completed';

      const rating = typeof value.rating === 'number' ? value.rating : null;
      const review = typeof value.review === 'string' ? value.review : null;
      const completionDate = value.completionDate || value.endDate ? new Date(value.completionDate || value.endDate) : null;
      const postUri = typeof value.postUri === 'string' ? value.postUri : (typeof value.blueskyPostUri === 'string' ? value.blueskyPostUri : null);
      const hoursPlayed = typeof value.hoursPlayed === 'number' ? value.hoursPlayed : null;
      const platform = typeof value.platform === 'string' ? value.platform : null;
      const recommended = typeof value.recommended === 'boolean' ? value.recommended : null;
      const difficulty = typeof value.difficulty === 'string' ? value.difficulty : null;
      const replayCount = typeof value.replayCount === 'number' ? value.replayCount : null;
      const wouldReplay = typeof value.wouldReplay === 'boolean' ? value.wouldReplay : null;
      const mood = typeof value.mood === 'string' ? value.mood : null;
      const createdAt = record.created_at ? new Date(record.created_at) : new Date();

      await client.query(`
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
        record.repo_did,
        record.created_by_handle || 'unknown-user',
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

    console.log('Backfill successfully finished!');
  } catch (error) {
    console.error('Backfill failed:', error);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(console.error);
