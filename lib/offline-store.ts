import { parseStoredData } from './calc';
import type { TrackerSnapshot, TrackerStore } from './storage';
import type { StoredData } from './types';

export type SyncStatus = 'synced' | 'saving' | 'offline';

/** Minimal slice of the Storage API, so this is testable without a browser. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type OfflineStore = TrackerStore & { dispose: () => void };

/**
 * Stand-in for localStorage during server-side rendering, where `window` doesn't exist.
 * Nothing persists — the browser builds the real store again on hydration.
 */
export function memoryKeyValueStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

/**
 * Keeps the app usable without a connection.
 *
 * Every save lands in a local cache first and only then goes to the server, so a dropped
 * connection never costs you an entry. A failed save is remembered and retried when the
 * browser comes back online; queued edits collapse into the latest snapshot.
 *
 * The snapshot isn't written wholesale: the remote store diffs it per day, so reconnecting
 * writes only the days edited here and leaves days another device changed alone.
 */
export function createOfflineStore(
  remote: TrackerStore,
  {
    cacheKey,
    storage,
    onStatus,
    retryMs = 30000,
    setTimer = setTimeout,
    clearTimer = clearTimeout,
  }: {
    cacheKey: string;
    storage: KeyValueStore;
    onStatus?: (status: SyncStatus) => void;
    retryMs?: number;
    setTimer?: typeof setTimeout;
    clearTimer?: typeof clearTimeout;
  },
): OfflineStore {
  let pending: TrackerSnapshot | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const status = (next: SyncStatus) => onStatus?.(next);

  function readCache(): StoredData | null {
    try {
      const raw = storage.getItem(cacheKey);
      return raw ? parseStoredData(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  function writeCache(snapshot: TrackerSnapshot) {
    try {
      storage.setItem(cacheKey, JSON.stringify(snapshot));
    } catch {
      // Full or blocked storage: the server copy is still attempted below.
    }
  }

  async function flush(): Promise<void> {
    if (!pending) return;
    const snapshot = pending;
    status('saving');

    try {
      await remote.save(snapshot);
      // Only clear if nothing newer arrived while the request was in flight.
      if (pending === snapshot) {
        pending = null;
        status('synced');
      } else {
        await flush();
      }
    } catch {
      status('offline');
      scheduleRetry();
    }
  }

  function scheduleRetry() {
    if (timer !== null) return;
    timer = setTimer(() => {
      timer = null;
      void flush();
    }, retryMs);
  }

  const onOnline = () => {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    void flush();
  };

  if (typeof window !== 'undefined') window.addEventListener('online', onOnline);

  return {
    async load() {
      try {
        const fromServer = await remote.load();
        if (fromServer) {
          // Cache what the server has so the next cold start works offline.
          writeCache(fromServer as TrackerSnapshot);
          status(pending ? 'offline' : 'synced');
        }
        return fromServer;
      } catch (error) {
        const cached = readCache();
        // With no cache there's nothing safe to show — let the caller block saving
        // rather than start empty and overwrite the server copy.
        if (!cached) throw error;
        status('offline');
        return cached;
      }
    },

    async save(snapshot) {
      writeCache(snapshot);
      pending = snapshot;
      await flush();
    },

    isIdle() {
      return pending === null;
    },

    dispose() {
      if (typeof window !== 'undefined') window.removeEventListener('online', onOnline);
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
  };
}
