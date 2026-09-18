import type { SupabaseClient } from '@supabase/supabase-js';
import type { TrackerStore } from './storage';
import { diffRows, normalizeEntry, rowsToSnapshot, snapshotToRows } from './sync';
import { withTimeout } from './with-timeout';
import type { ArchivedWeekRow, ProfileRow, RowSet } from './sync';

/**
 * Per-user store backed by Postgres. Every query is scoped by RLS to the signed-in user;
 * the explicit user_id here is what the policies check writes against.
 *
 * Writes are per-day: each save compares the snapshot against the last state known to be
 * on the server and touches only the days that actually changed. So editing Tuesday writes
 * one row, and a device that was offline no longer overwrites days it never touched.
 */
export function createSupabaseStore(client: SupabaseClient, userId: string): TrackerStore {
  /** What we believe the server holds. Null until a successful read. */
  let baseline: RowSet | null = null;

  async function readRows(): Promise<RowSet> {
    const [profile, entries, weeks] = await Promise.all([
      client.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
      client.from('entries').select('*').eq('user_id', userId).order('date'),
      client.from('archived_weeks').select('*').eq('user_id', userId).order('week_start'),
    ]);

    const failure = profile.error ?? entries.error ?? weeks.error;
    if (failure) throw new Error(failure.message);

    return {
      profile: (profile.data as ProfileRow) ?? null!,
      entries: ((entries.data as Record<string, unknown>[]) ?? []).map(normalizeEntry),
      weeks: (weeks.data as ArchivedWeekRow[]) ?? [],
    };
  }

  /**
   * Retry a failed read a few times before giving up. A failed first load blocks saving for the
   * whole session (see TrackerApp), so a transient blip — a network hiccup, or the API briefly
   * rejecting a just-issued token as "issued in the future" — shouldn't be allowed to cause it.
   */
  async function readRowsWithRetry(): Promise<RowSet> {
    const delays = [300, 800, 2000];
    for (let attempt = 0; ; attempt++) {
      try {
        // Each attempt has its own deadline: offline, the request can otherwise hang for good.
        return await withTimeout(readRows(), 'load');
      } catch (error) {
        if (attempt >= delays.length) throw error;
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }
  }

  return {
    async load() {
      const rows = await readRowsWithRetry();
      baseline = rows;
      return rowsToSnapshot({ profile: rows.profile ?? null, entries: rows.entries, weeks: rows.weeks });
    },

    async save(snapshot) {
      const { profile, entries, weeks } = snapshotToRows(snapshot);
      const next: RowSet = { profile, entries, weeks };

      // No baseline (first save after an offline start): read first, so we diff against
      // what's really there instead of blindly rewriting every row.
      if (!baseline) {
        try {
          baseline = await readRows();
        } catch {
          baseline = null;
        }
      }

      const { entryUpserts, entryDeletes, weekUpserts, weekDeletes, profileChanged } = diffRows(
        baseline,
        next,
      );
      const now = new Date().toISOString();

      if (profileChanged) {
        const write = await client
          .from('profiles')
          .upsert({ user_id: userId, ...profile, updated_at: now }, { onConflict: 'user_id' });
        if (write.error) throw new Error(write.error.message);
      }

      if (entryUpserts.length) {
        const write = await client
          .from('entries')
          .upsert(
            entryUpserts.map((entry) => ({ user_id: userId, ...entry, updated_at: now })),
            { onConflict: 'user_id,date' },
          );
        if (write.error) throw new Error(write.error.message);
      }

      if (entryDeletes.length) {
        const del = await client.from('entries').delete().eq('user_id', userId).in('date', entryDeletes);
        if (del.error) throw new Error(del.error.message);
      }

      if (weekUpserts.length) {
        const write = await client
          .from('archived_weeks')
          .upsert(
            weekUpserts.map((week) => ({ user_id: userId, ...week })),
            { onConflict: 'user_id,week_start,week_end' },
          );
        if (write.error) throw new Error(write.error.message);
      }

      for (const week of weekDeletes) {
        const del = await client
          .from('archived_weeks')
          .delete()
          .eq('user_id', userId)
          .eq('week_start', week.week_start)
          .eq('week_end', week.week_end);
        if (del.error) throw new Error(del.error.message);
      }

      // Only now is this snapshot known to be on the server.
      baseline = next;
    },
  };
}
