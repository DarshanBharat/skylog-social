import { AsyncLocalStorage } from 'node:async_hooks';

type StageMetric = {
  count: number;
  durationMs: number;
};

export type RequestMetrics = Map<string, StageMetric>;

const storage = new AsyncLocalStorage<RequestMetrics>();

export function runWithRequestMetrics<T>(fn: (metrics: RequestMetrics) => Promise<T>) {
  const metrics: RequestMetrics = new Map();
  return storage.run(metrics, () => fn(metrics));
}

export async function measureRequestStage<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const metrics = storage.getStore();
  if (!metrics) return fn();

  const startedAt = performance.now();
  try {
    return await fn();
  } finally {
    const durationMs = performance.now() - startedAt;
    const current = metrics.get(name) || { count: 0, durationMs: 0 };
    current.count += 1;
    current.durationMs += durationMs;
    metrics.set(name, current);
  }
}

export function formatServerTiming(metrics: RequestMetrics) {
  return Array.from(metrics.entries())
    .sort((a, b) => b[1].durationMs - a[1].durationMs)
    .map(([name, metric]) => {
      const token = name.replace(/[^a-zA-Z0-9_.-]/g, '_');
      return `${token};dur=${metric.durationMs.toFixed(1)};desc="${metric.count} call${metric.count === 1 ? '' : 's'}"`;
    });
}

export function metricsForLog(metrics: RequestMetrics) {
  return Object.fromEntries(
    Array.from(metrics.entries()).map(([name, metric]) => [
      name,
      { count: metric.count, durationMs: Math.round(metric.durationMs) }
    ])
  );
}
