"use client";

type CacheEntry<T> = {
  ts: number;
  data: T;
};

const STORAGE_PREFIX = "cs_client_cache:";
const DEFAULT_TTL_MS = 2 * 60 * 1000;

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export function readClientCache<T>(key: string, ttlMs: number = DEFAULT_TTL_MS): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (mem) {
    if (now - mem.ts <= ttlMs) {
      return mem.data;
    }
    memoryCache.delete(key);
  }

  if (typeof window === "undefined") return null;

  try {
    const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed?.ts || now - parsed.ts > ttlMs) {
      window.sessionStorage.removeItem(`${STORAGE_PREFIX}${key}`);
      return null;
    }
    memoryCache.set(key, parsed);
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

export function writeClientCache<T>(key: string, data: T): void {
  const entry: CacheEntry<T> = { ts: Date.now(), data };
  memoryCache.set(key, entry);

  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // sessionStorage pode estar cheio ou indisponível
  }
}

export function invalidateClientCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
  } else {
    for (const key of memoryCache.keys()) {
      if (key.startsWith(prefix)) {
        memoryCache.delete(key);
      }
    }
  }

  if (typeof window === "undefined") return;
  try {
    const targetPrefix = prefix ? `${STORAGE_PREFIX}${prefix}` : STORAGE_PREFIX;
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const storageKey = window.sessionStorage.key(i);
      if (storageKey && storageKey.startsWith(targetPrefix)) {
        keysToRemove.push(storageKey);
      }
    }
    for (const storageKey of keysToRemove) {
      window.sessionStorage.removeItem(storageKey);
    }
  } catch {
    // sessionStorage indisponível
  }
}

export async function getOrFetchClientCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  options?: { ttlMs?: number; force?: boolean },
): Promise<T> {
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
  if (!options?.force) {
    const cached = readClientCache<T>(key, ttlMs);
    if (cached !== null) {
      return cached;
    }
  }

  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = fetcher()
    .then((data) => {
      writeClientCache(key, data);
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}
