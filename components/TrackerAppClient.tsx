'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createOfflineStore, memoryKeyValueStore } from '../lib/offline-store';
import type { SyncStatus } from '../lib/offline-store';
import { createSupabaseStore } from '../lib/supabase-store';
import { createSupabaseWorkoutStore } from '../lib/workout-store';
import { createHealthSettingsStore } from '../lib/health-store';
import { createClient } from '../lib/supabase/client';
import { TrackerApp } from './TrackerApp';

/** Binds the signed-in user's Postgres store, wrapped in an offline cache, to the app. */
export function TrackerAppClient({ userId, email }: { userId: string; email: string }) {
  const router = useRouter();
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const savingSince = useRef<ReturnType<typeof setTimeout> | null>(null);

  /*
   * Most saves finish in a few tens of milliseconds — showing "Saving…" for those made the badge
   * blink on every keystroke and on a theme or language change. It only appears if a save is
   * still running after a moment; "Offline" always shows at once.
   */
  const handleStatus = useCallback((status: SyncStatus) => {
    if (status === 'saving') {
      savingSince.current ??= setTimeout(() => {
        savingSince.current = null;
        setSyncStatus('saving');
      }, 800);
      return;
    }
    if (savingSince.current) {
      clearTimeout(savingSince.current);
      savingSince.current = null;
    }
    setSyncStatus(status);
  }, []);

  useEffect(
    () => () => {
      if (savingSince.current) clearTimeout(savingSince.current);
    },
    [],
  );

  const supabase = useMemo(() => createClient(), []);
  const store = useMemo(
    () =>
      createOfflineStore(createSupabaseStore(supabase, userId), {
        cacheKey: `cut-tracker-cache:${userId}`,
        // This runs during SSR too, where `window` doesn't exist.
        storage: typeof window === 'undefined' ? memoryKeyValueStore() : window.localStorage,
        onStatus: handleStatus,
      }),
    [supabase, userId, handleStatus],
  );

  const workoutCacheKey = `cut-tracker-workout:${userId}`;
  const workoutStore = useMemo(() => createSupabaseWorkoutStore(supabase, userId), [supabase, userId]);

  const healthStore = useMemo(() => createHealthSettingsStore(supabase, userId), [supabase, userId]);

  useEffect(() => () => store.dispose(), [store]);

  async function signOut() {
    // Clear the cached copies so the next person on this device can't read them.
    try {
      window.localStorage.removeItem(`cut-tracker-cache:${userId}`);
      window.localStorage.removeItem(`${workoutCacheKey}:library`);
      window.localStorage.removeItem(`${workoutCacheKey}:session`);
    } catch {
      // Blocked storage — signing out still proceeds.
    }
    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  return (
    <TrackerApp
      store={store}
      workoutStore={workoutStore}
      workoutCacheKey={workoutCacheKey}
      account={{ email, onSignOut: signOut }}
      syncStatus={syncStatus}
      healthStore={healthStore}
    />
  );
}
