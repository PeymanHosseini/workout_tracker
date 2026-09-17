'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createOfflineStore } from '../lib/offline-store';
import type { SyncStatus } from '../lib/offline-store';
import { createSupabaseStore } from '../lib/supabase-store';
import { createClient } from '../lib/supabase/client';
import { TrackerApp } from './TrackerApp';

/** Binds the signed-in user's Postgres store, wrapped in an offline cache, to the app. */
export function TrackerAppClient({ userId, email }: { userId: string; email: string }) {
  const router = useRouter();
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');

  const supabase = useMemo(() => createClient(), []);
  const store = useMemo(
    () =>
      createOfflineStore(createSupabaseStore(supabase, userId), {
        cacheKey: `cut-tracker-cache:${userId}`,
        storage: window.localStorage,
        onStatus: setSyncStatus,
      }),
    [supabase, userId],
  );

  useEffect(() => () => store.dispose(), [store]);

  async function signOut() {
    // Clear the cached copy so the next person on this device can't read it.
    window.localStorage.removeItem(`cut-tracker-cache:${userId}`);
    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  return <TrackerApp store={store} account={{ email, onSignOut: signOut }} syncStatus={syncStatus} />;
}
