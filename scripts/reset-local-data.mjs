import { Pool } from 'pg';
import { loadLocalEnv } from './load-env.mjs';

loadLocalEnv();
const url = new URL(process.env.DATABASE_URL || '');
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/skylog') {
  throw new Error('Reset is limited to the local skylog database.');
}
const allowed = new Set([
  'oauth_sessions', 'game_cache', 'game_logs', 'follows', 'moderation_users',
  'reviews', 'groups', 'group_memberships', 'group_messages', 'moderation_labels',
  'reports', 'moderation_actions', 'appeals', 'user_blocks', 'user_mutes',
  'trust_scores', 'rate_limits', 'audit_logs', 'managed_records',
  'delegated_repo_auth', 'hidden_subjects', 'group_chat_messages', 'lobbies',
  'moderation_reports', 'moderation_decisions', 'moderation_audit'
]);
const pool = new Pool({ connectionString: url.toString(), connectionTimeoutMillis: 5000 });
const client = await pool.connect();
try {
  const tables = (await client.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename")).rows.map(row => row.tablename);
  const unknown = tables.filter(name => !allowed.has(name) && name !== 'schema_migrations');
  if (unknown.length) throw new Error(`Unrecognized tables; reset aborted: ${unknown.join(', ')}`);
  const targets = tables.filter(name => allowed.has(name));
  async function counts() {
    const result = {};
    for (const name of targets) result[name] = Number((await client.query(`SELECT count(*) AS n FROM public."${name}"`)).rows[0].n);
    return result;
  }
  console.log(JSON.stringify({ target: `${url.hostname}:${url.port || '5432'}/skylog`, before: await counts(), preserved: tables.filter(name => !allowed.has(name)) }, null, 2));
  if (process.argv.includes('--confirm=skylog')) {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout = '5s'");
    if (targets.length) await client.query(`TRUNCATE TABLE ${targets.map(name => `public."${name}"`).join(', ')} RESTART IDENTITY`);
    const after = await counts();
    if (Object.values(after).some(n => n !== 0)) throw new Error('Empty-table verification failed');
    await client.query('COMMIT');
    console.log(JSON.stringify({ cleared: true, after }, null, 2));
  } else {
    console.log('Read-only inspection. Pass --confirm=skylog to erase the listed application tables.');
  }
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  client.release();
  await pool.end();
}
