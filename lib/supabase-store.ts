import type { SupabaseClient } from '@supabase/supabase-js';
import type { TrackerStore } from './storage';
import { diffRows, normalizeEntry, rowsToSnapshot, shownDates, snapshotToRows, withinDates } from './sync';
import { withTimeout } from './with-timeout';
import type { ArchivedWeekRow, ProfileRow, RowSet } from './sync';

/**
 * Per-user store backed by Postgres. Every query is scoped by RLS to the signed-in user;
 * the explicit user_id here is what the policies check writes against.
 *
 * Writes are per day and per field: each save compares the snapshot against what this copy
 * last showed and sends only the numbers that changed, through `patch_entries`. So editing
 * Tuesday's weight writes one value, a device that was offline doesn't overwrite days it never
 * touched, and a value imported from Apple Health since this copy loaded survives an edit to
 * the same day.
 */
export function createSupabaseStore(client: SupabaseClient, userId: string): TrackerStore {
  /**
   * What this copy has shown — the server's rows for the days on screen. Null until a
   * successful read. Rows for other days (imported ahead of the live week) are left out, so
   * they're never diffed against or deleted.
   */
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
      const snapshot = rowsToSnapshot({ profile: rows.profile ?? null, entries: rows.entries, weeks: rows.weeks });
      baseline = withinDates(rows, shownDates(snapshot));
      return snapshot;
    },

    async save(snapshot) {
      const { profile, entries, weeks } = snapshotToRows(snapshot);
      const next: RowSet = { profile, entries, weeks };

      // No baseline (first save after an offline start): read first, so we diff against
      // what's really there instead of blindly rewriting every row — but clear nothing.
      let withholdDeletes = false;
      if (!baseline) {
        withholdDeletes = true;
        try {
          baseline = withinDates(await readRows(), shownDates(snapshot));
        } catch {
          baseline = null;
        }
      }

      const { entryPatches, weekUpserts, weekDeletes, profileChanged } = diffRows(baseline, next, {
        withholdDeletes,
      });
      const now = new Date().toISOString();

      if (profileChanged) {
        const write = await client
          .from('profiles')
          .upsert({ user_id: userId, ...profile, updated_at: now }, { onConflict: 'user_id' });
        if (write.error) throw new Error(write.error.message);
      }

      // patch_entries takes at most 400 days per call (an import can touch many).
      for (let i = 0; i < entryPatches.length; i += 400) {
        const write = await client.rpc('patch_entries', { p_patches: entryPatches.slice(i, i + 400) });
        if (write.error) throw new Error(write.error.message);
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
