import crypto from 'node:crypto';
import { env } from '$env/dynamic/private';
import { Pool, type PoolClient, type PoolConfig, type QueryResultRow } from 'pg';
import { measureRequestStage } from '$lib/server/requestMetrics';

let pool: Pool | null = null;

function getConnectionString() {
  return env.DATABASE_URL?.trim() || '';
}

function shouldUseSsl() {
  const sslMode = String(env.PGSSLMODE || env.POSTGRES_SSL || '').toLowerCase();
  return sslMode === 'require';
}

function allowInsecureSsl() {
  return String(env.POSTGRES_SSL_INSECURE_ALLOW || '').toLowerCase() === 'true';
}

function positiveInteger(name: string, fallback: number) {
  const value = Number(env[name] || '');
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function isPostgresConfigured() {
  return Boolean(getConnectionString());
}

function buildPool() {
  const config: PoolConfig = {
    connectionString: getConnectionString(),
    max: positiveInteger('POSTGRES_POOL_MAX', 30),
    connectionTimeoutMillis: positiveInteger('POSTGRES_CONNECT_TIMEOUT_MS', 5_000),
    idleTimeoutMillis: positiveInteger('POSTGRES_IDLE_TIMEOUT_MS', 30_000),
    statement_timeout: positiveInteger('POSTGRES_STATEMENT_TIMEOUT_MS', 10_000),
    query_timeout: positiveInteger('POSTGRES_QUERY_TIMEOUT_MS', 12_000),
    application_name: env.POSTGRES_APPLICATION_NAME || 'skylog-web'
  };

  if (shouldUseSsl()) {
    config.ssl = allowInsecureSsl() ? { rejectUnauthorized: false } : { rejectUnauthorized: true };
  }

  const nextPool = new Pool(config);
  nextPool.on('error', (error) => {
    console.error('[postgres] idle client error', error);
  });
  return nextPool;
}

export function getPostgresPool() {
  if (!isPostgresConfigured()) {
    throw new Error('DATABASE_URL is not configured');
  }

  if (!pool) {
    pool = buildPool();
  }

  return pool;
}

export async function queryRows<T extends QueryResultRow>(text: string, params: unknown[] = []) {
  return measureRequestStage('db.query', async () => {
    // Generate a quick hash of the query text to use as the prepared statement name
    const name = 'stmt_' + crypto.createHash('md5').update(text).digest('hex');
    const result = await getPostgresPool().query<T>({ name, text, values: params });
    return result.rows;
  });
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>) {
  return measureRequestStage('db.transaction', async () => {
    const client = await getPostgresPool().connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });
}

export async function withPostgresAdvisoryLock<T>(
  lockId: number,
  fn: () => Promise<T>
): Promise<T | null> {
  const client = await getPostgresPool().connect();
  let locked = false;
  try {
    const result = await client.query<{ locked: boolean }>(
      'SELECT pg_try_advisory_lock($1) AS locked',
      [lockId]
    );
    locked = Boolean(result.rows[0]?.locked);
    if (!locked) return null;
    return await fn();
  } finally {
    if (locked) {
      await client.query('SELECT pg_advisory_unlock($1)', [lockId]).catch(() => {});
    }
    client.release();
  }
}

export function getPostgresPoolStats() {
  if (!pool) return { total: 0, idle: 0, waiting: 0 };
  return {
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount
  };
}

export function toIsoString(value: unknown) {
  if (!value) return undefined;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}
