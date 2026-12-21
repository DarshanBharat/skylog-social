import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || process.env.VALKEY_URL || '';

interface MemoryCacheEntry<T> {
  data: T;
  expiresAt: number;
}

const MEMORY_CACHE = new Map<string, MemoryCacheEntry<any>>();
const IN_FLIGHT_REQUESTS = new Map<string, Promise<any>>();
const MAX_MEMORY_ENTRIES = 3000;

let redisClient: Redis | null = null;
let redisAvailable = false;

if (REDIS_URL) {
  try {
    redisClient = new Redis(REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      commandTimeout: 2000,
      retryStrategy(times) {
        if (times > 3) return null;
        return Math.min(times * 100, 1000);
      }
    });

    redisClient.on('connect', () => {
      redisAvailable = true;
      console.info('[cache] connected to Valkey/Redis cache store');
    });

    redisClient.on('error', (err) => {
      redisAvailable = false;
      console.warn('[cache] Redis connection issue, operating with in-memory fallback:', err.message);
    });

    void redisClient.connect().catch(() => {
      redisAvailable = false;
    });
  } catch (err: any) {
    console.warn('[cache] Redis initialization failed, using in-memory cache:', err.message);
  }
}

function getMemory<T>(key: string): T | null {
  const now = Date.now();
  const entry = MEMORY_CACHE.get(key);
  if (entry && entry.expiresAt > now) {
    return entry.data as T;
  }
  if (entry) {
    MEMORY_CACHE.delete(key);
  }
  return null;
}

function setMemory<T>(key: string, data: T, ttlSeconds: number): void {
  if (MEMORY_CACHE.size >= MAX_MEMORY_ENTRIES) {
    const pruneNow = Date.now();
    for (const [k, v] of MEMORY_CACHE.entries()) {
      if (v.expiresAt <= pruneNow || MEMORY_CACHE.size >= MAX_MEMORY_ENTRIES) {
        MEMORY_CACHE.delete(k);
      }
      if (MEMORY_CACHE.size < MAX_MEMORY_ENTRIES * 0.8) break;
    }
  }
  MEMORY_CACHE.set(key, { data, expiresAt: Date.now() + ttlSeconds * 1000 });
}

export async function getCached<T>(key: string): Promise<{ data: T; isStale: boolean } | null> {
  const memoryHit = getMemory<T>(key);
  if (memoryHit !== null) return { data: memoryHit, isStale: false };

  if (redisAvailable && redisClient) {
    try {
      const raw = await redisClient.get(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && 'd' in parsed && 'e' in parsed) {
          const isStale = Date.now() > parsed.e;
          setMemory(key, parsed.d as T, 30);
          return { data: parsed.d as T, isStale };
        } else {
          // Legacy format fallback
          setMemory(key, parsed as T, 30);
          return { data: parsed as T, isStale: false };
        }
      }
    } catch {
    }
  }

  return null;
}

export async function setCached<T>(key: string, data: T, ttlSeconds: number): Promise<void> {
  setMemory(key, data, ttlSeconds);

  if (redisAvailable && redisClient) {
    try {
      // Keep in Redis twice as long as the TTL, so it can be served stale while revalidating
      const redisTtl = ttlSeconds * 2;
      const payload = { d: data, e: Date.now() + ttlSeconds * 1000 };
      await redisClient.set(key, JSON.stringify(payload), 'EX', redisTtl);
    } catch {
    }
  }
}

export async function deleteCached(key: string): Promise<void> {
  MEMORY_CACHE.delete(key);
  if (redisAvailable && redisClient) {
    try {
      await redisClient.del(key);
    } catch {}
  }
}

export async function getOrSetCached<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const existing = await getCached<T>(key);
  
  // If we have data and it's not stale, return it immediately
  if (existing !== null && !existing.isStale) {
    return existing.data;
  }

  const inFlight = IN_FLIGHT_REQUESTS.get(key);
  if (inFlight) {
    // If it's stale but we already have an in-flight fetch, just return the stale data immediately (SWR)
    if (existing !== null) return existing.data;
    return inFlight as Promise<T>;
  }

  const promise = (async () => {
    try {
      const result = await fetcher();
      if (result !== null && result !== undefined) {
        await setCached(key, result, ttlSeconds);
      }
      return result;
    } finally {
      IN_FLIGHT_REQUESTS.delete(key);
    }
  })();

  IN_FLIGHT_REQUESTS.set(key, promise);

  // SWR: If we had stale data, return it immediately and let the promise resolve in the background
  if (existing !== null) {
    // Suppress unhandled rejection since it's backgrounded
    promise.catch(e => console.error('[cache] SWR background fetch failed for', key, e));
    return existing.data;
  }

  return promise;
}

