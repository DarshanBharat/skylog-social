import { spawn } from 'node:child_process';

await new Promise((resolve, reject) => {
  const migration = spawn(process.execPath, ['scripts/db-migrate.mjs'], {
    stdio: 'inherit',
    env: process.env
  });
  migration.once('error', reject);
  migration.once('exit', (code, signal) => {
    if (code === 0) {
      resolve();
      return;
    }
    reject(new Error(`database migration failed (${signal || `exit ${code}`})`));
  });
});

await import('./production-server.mjs');
