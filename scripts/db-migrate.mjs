import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Pool } from 'pg';
import { loadLocalEnv } from './load-env.mjs';

loadLocalEnv();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('DATABASE_URL is required to run migrations.');
  process.exit(1);
}

const migrationsDir = resolve('db', 'migrations');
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
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const files = (await readdir(migrationsDir))
      .filter((name) => name.endsWith('.sql'))
      .sort();

    const applied = new Set(
      (await client.query('SELECT filename FROM schema_migrations')).rows.map((row) => row.filename)
    );

    for (const filename of files) {
      if (applied.has(filename)) {
        console.log(`skip ${filename}`);
        continue;
      }

      const sql = await readFile(join(migrationsDir, filename), 'utf-8');
      console.log(`apply ${filename}`);
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
      await client.query('COMMIT');
    }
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
