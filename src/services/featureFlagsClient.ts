import { useEffect, useState } from 'react';
import {
  DEFAULT_FEATURE_FLAGS,
  normalizeFeatureFlags,
  type FeatureFlags,
} from './adminGaps';

const CACHE_TTL_MS = 60_000;
let cachedFlags: FeatureFlags = { ...DEFAULT_FEATURE_FLAGS };
let cacheExpiresAt = 0;
let inFlightPromise: Promise<FeatureFlags> | null = null;
const listeners = new Set<(flags: FeatureFlags) => void>();

function notifyListeners(flags: FeatureFlags): void {
  for (const fn of listeners) {
    try {
      fn(flags);
    } catch {
      // ignore listener errors
    }
  }
}

export function getCachedFeatureFlags(): FeatureFlags {
  return cachedFlags;
}

export function setCachedFeatureFlags(next: FeatureFlags): void {
  cachedFlags = normalizeFeatureFlags(next);
  cacheExpiresAt = Date.now() + CACHE_TTL_MS;
  notifyListeners(cachedFlags);
}

export function invalidateFeatureFlagsCache(): void {
  cacheExpiresAt = 0;
}

/**
 * Fetches server-authoritative feature flags with fail-safe fallback to defaults.
 * Never throws or blocks app startup.
 */
export async function fetchPublicFeatureFlags(forceRefresh = false): Promise<FeatureFlags> {
  const now = Date.now();
  if (!forceRefresh && cacheExpiresAt > now) {
    return cachedFlags;
  }
  if (inFlightPromise && !forceRefresh) {
    return inFlightPromise;
  }
  inFlightPromise = (async () => {
    try {
      if (typeof fetch !== 'function') return cachedFlags;
      const res = await fetch('/api/feature-flags', { method: 'GET' });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.toLowerCase().includes('application/json')) {
        cacheExpiresAt = Date.now() + 15_000;
        return cachedFlags;
      }
      const data = (await res.json().catch(() => null)) as { flags?: unknown } | null;
      const normalized = data?.flags ? normalizeFeatureFlags(data.flags) : { ...DEFAULT_FEATURE_FLAGS };
      cachedFlags = normalized;
      cacheExpiresAt = Date.now() + CACHE_TTL_MS;
      notifyListeners(normalized);
      return normalized;
    } catch {
      cacheExpiresAt = Date.now() + 15_000;
      return cachedFlags;
    } finally {
      inFlightPromise = null;
    }
  })();
  return inFlightPromise;
}

export function useFeatureFlags(): FeatureFlags {
  const [flags, setFlags] = useState<FeatureFlags>(() => cachedFlags);

  useEffect(() => {
    let active = true;
    const listener = (next: FeatureFlags) => {
      if (active) setFlags(next);
    };
    listeners.add(listener);
    void fetchPublicFeatureFlags().then((loaded) => {
      if (active) setFlags(loaded);
    });
    return () => {
      active = false;
      listeners.delete(listener);
    };
  }, []);

  return flags;
}
