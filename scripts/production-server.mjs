import cluster from 'node:cluster';
import { availableParallelism } from 'node:os';

function workerCount() {
  const configured = Number(process.env.WEB_CONCURRENCY || '');
  if (Number.isInteger(configured) && configured > 0) return configured;
  return Math.max(2, Math.min(4, availableParallelism()));
}

if (cluster.isPrimary) {
  const count = workerCount();
  let shuttingDown = false;
  console.info(`[cluster] starting ${count} SvelteKit workers`);

  for (let index = 0; index < count; index += 1) cluster.fork();

  cluster.on('exit', (worker, code, signal) => {
    console.warn('[cluster] worker exited', { pid: worker.process.pid, code, signal });
    if (!shuttingDown) {
      cluster.fork();
      return;
    }
    const remainingWorkers = Object.values(cluster.workers || {}).filter(Boolean);
    if (remainingWorkers.length === 0) process.exit(0);
  });

  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(`[cluster] received ${signal}; stopping workers`);
    for (const worker of Object.values(cluster.workers || {})) {
      worker?.process.kill(signal);
    }
    setTimeout(() => process.exit(1), 15_000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
} else {
  await import('../build/index.js');
}
