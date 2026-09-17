'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseStore } from '../lib/supabase-store';
import { createClient } from '../lib/supabase/client';
import { TrackerApp } from './TrackerApp';

/** Binds the signed-in user's Postgres-backed store to the app. */
export function TrackerAppClient({ userId, email }: { userId: string; email: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const store = useMemo(() => createSupabaseStore(supabase, userId), [supabase, userId]);

  async function signOut() {
    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  return <TrackerApp store={store} account={{ email, onSignOut: signOut }} />;
}
