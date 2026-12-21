import { Pool } from 'pg';
import { loadLocalEnv } from './load-env.mjs';
import { execSync } from 'child_process';

loadLocalEnv();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('DATABASE_URL is required to clear database.');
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
    console.log('Dropping all tables...');
    await client.query(`
      DROP TABLE IF EXISTS managed_records CASCADE;
      DROP TABLE IF EXISTS delegated_repo_auth CASCADE;
      DROP TABLE IF EXISTS hidden_subjects CASCADE;
      DROP TABLE IF EXISTS group_chat_messages CASCADE;
      DROP TABLE IF EXISTS lobbies CASCADE;
      DROP TABLE IF EXISTS moderation_reports CASCADE;
      DROP TABLE IF EXISTS moderation_actions CASCADE;
      DROP TABLE IF EXISTS moderation_decisions CASCADE;
      DROP TABLE IF EXISTS moderation_audit CASCADE;
      DROP TABLE IF EXISTS game_cache CASCADE;
      DROP TABLE IF EXISTS game_logs CASCADE;
      DROP TABLE IF EXISTS follows CASCADE;
      DROP TABLE IF EXISTS schema_migrations CASCADE;
      
      DROP TABLE IF EXISTS oauth_sessions CASCADE;
      DROP TABLE IF EXISTS reviews CASCADE;
      DROP TABLE IF EXISTS groups CASCADE;
      DROP TABLE IF EXISTS group_memberships CASCADE;
      DROP TABLE IF EXISTS group_messages CASCADE;
      DROP TABLE IF EXISTS moderation_labels CASCADE;
      DROP TABLE IF EXISTS reports CASCADE;
      DROP TABLE IF EXISTS appeals CASCADE;
      DROP TABLE IF EXISTS user_blocks CASCADE;
      DROP TABLE IF EXISTS user_mutes CASCADE;
      DROP TABLE IF EXISTS trust_scores CASCADE;
      DROP TABLE IF EXISTS rate_limits CASCADE;
      DROP TABLE IF EXISTS audit_logs CASCADE;
      DROP TABLE IF EXISTS moderation_users CASCADE;
    `);
    console.log('All tables dropped successfully.');
  } catch (error) {
    console.error('Failed to drop tables:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }

  console.log('Running migrations...');
  execSync('node scripts/db-migrate.mjs', { stdio: 'inherit' });
  console.log('Database cleared and migrated successfully.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
