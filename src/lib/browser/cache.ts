interface CacheEnvelope<T> {
  expiresAt: number;
  value: T;
}

function hasLocalStorage() {
  try { return typeof window !== 'undefined' && typeof localStorage !== 'undefined'; }
  catch { return false; }
}

export function readCachedValue<T>(key: string): T | null {
  if (!hasLocalStorage()) return null;

  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.expiresAt !== 'number') {
      localStorage.removeItem(key);
      return null;
    }

    if (Date.now() > parsed.expiresAt) {
      localStorage.removeItem(key);
      return null;
    }

    return parsed.value;
  } catch {
    try { localStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
    return null;
  }
}

export function writeCachedValue<T>(key: string, value: T, ttlMs: number) {
  if (!hasLocalStorage()) return;

  const payload: CacheEnvelope<T> = {
    expiresAt: Date.now() + ttlMs,
    value
  };

  try { localStorage.setItem(key, JSON.stringify(payload)); }
  catch { /* Caching is optional when storage is full or unavailable. */ }
}
