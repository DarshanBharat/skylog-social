export interface RateLimitConfig {
  max: number;      // Maximum number of requests allowed in the window
  windowMs: number; // Time window in milliseconds
}

interface RequestRecord {
  timestamps: number[];
}

const stores = new Map<string, Map<string, RequestRecord>>();

export function rateLimit(
  ip: string,
  limitKey: string,
  config: RateLimitConfig
): { allowed: boolean; remaining: number; reset: number } {
  const now = Date.now();
  if (!stores.has(limitKey)) {
    stores.set(limitKey, new Map());
  }
  const store = stores.get(limitKey)!;

  if (!store.has(ip)) {
    store.set(ip, { timestamps: [] });
  }

  const record = store.get(ip)!;
  // Filter out timestamps older than the window
  record.timestamps = record.timestamps.filter((t) => now - t < config.windowMs);

  if (record.timestamps.length >= config.max) {
    const oldest = record.timestamps[0];
    const reset = oldest + config.windowMs;
    return {
      allowed: false,
      remaining: 0,
      reset
    };
  }

  record.timestamps.push(now);
  return {
    allowed: true,
    remaining: config.max - record.timestamps.length,
    reset: now + config.windowMs
  };
}

// Periodically clean up old entries to avoid memory leaks
if (typeof globalThis !== 'undefined' && !(globalThis as any).__rateLimitInterval) {
  (globalThis as any).__rateLimitInterval = setInterval(() => {
    const now = Date.now();
    for (const [limitKey, store] of stores.entries()) {
      for (const [ip, record] of store.entries()) {
        record.timestamps = record.timestamps.filter((t) => now - t < 3600000); // 1 hour max window cleanup
        if (record.timestamps.length === 0) {
          store.delete(ip);
        }
      }
      if (store.size === 0) {
        stores.delete(limitKey);
      }
    }
  }, 60000);
  (globalThis as any).__rateLimitInterval.unref?.();
}
