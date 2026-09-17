import type { SupabaseClient } from '@supabase/supabase-js';
import type { TrackerStore } from './storage';
import { rowsToSnapshot, snapshotToRows } from './sync';
import type { ArchivedWeekRow, EntryRow, ProfileRow } from './sync';

/**
 * Per-user store backed by Postgres. Every query is scoped by RLS to the signed-in user;
 * the explicit user_id here is what the policies check writes against.
 *
 * The app holds the user's whole dataset in memory (a year is ~365 small rows), so a save
 * reconciles the stored rows with that snapshot: upsert what's tracked, delete what isn't.
 */
export function createSupabaseStore(client: SupabaseClient, userId: string): TrackerStore {
  return {
    async load() {
      const [profile, entries, weeks] = await Promise.all([
        client.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
        client.from('entries').select('*').eq('user_id', userId).order('date'),
        client.from('archived_weeks').select('*').eq('user_id', userId).order('week_start'),
      ]);

      // Throw rather than return null: the caller must not treat a failed read as "no data",
      // or the next save would overwrite real rows with an empty snapshot.
      const failure = profile.error ?? entries.error ?? weeks.error;
      if (failure) throw new Error(failure.message);

      return rowsToSnapshot({
        profile: (profile.data as ProfileRow | null) ?? null,
        entries: (entries.data as EntryRow[]) ?? [],
        weeks: (weeks.data as ArchivedWeekRow[]) ?? [],
      });
    },

    async save(snapshot) {
      const { profile, entries, weeks } = snapshotToRows(snapshot);
      const now = new Date().toISOString();

      const profileWrite = await client
        .from('profiles')
        .upsert({ user_id: userId, ...profile, updated_at: now }, { onConflict: 'user_id' });
      if (profileWrite.error) throw new Error(profileWrite.error.message);

      if (entries.length) {
        const write = await client
          .from('entries')
          .upsert(
            entries.map((entry) => ({ user_id: userId, ...entry, updated_at: now })),
            { onConflict: 'user_id,date' },
          );
        if (write.error) throw new Error(write.error.message);
      }

      // Anything outside the dates the app still holds has been cleared or deleted here.
      const keptDates = new Set(entries.map((entry) => entry.date));
      const stale = await client
        .from('entries')
        .select('date')
        .eq('user_id', userId)
        .order('date');
      if (stale.error) throw new Error(stale.error.message);

      const toDelete = (stale.data as { date: string }[])
        .map((row) => row.date)
        .filter((date) => !keptDates.has(date));
      if (toDelete.length) {
        const del = await client.from('entries').delete().eq('user_id', userId).in('date', toDelete);
        if (del.error) throw new Error(del.error.message);
      }

      if (weeks.length) {
        const write = await client
          .from('archived_weeks')
          .upsert(
            weeks.map((week) => ({ user_id: userId, ...week })),
            { onConflict: 'user_id,week_start,week_end' },
          );
        if (write.error) throw new Error(write.error.message);
      }

      const keptWeeks = new Set(weeks.map((week) => `${week.week_start}:${week.week_end}`));
      const storedWeeks = await client
        .from('archived_weeks')
        .select('id, week_start, week_end')
        .eq('user_id', userId);
      if (storedWeeks.error) throw new Error(storedWeeks.error.message);

      const weekIdsToDelete = (storedWeeks.data as { id: string; week_start: string; week_end: string }[])
        .filter((week) => !keptWeeks.has(`${week.week_start}:${week.week_end}`))
        .map((week) => week.id);
      if (weekIdsToDelete.length) {
        const del = await client.from('archived_weeks').delete().in('id', weekIdsToDelete);
        if (del.error) throw new Error(del.error.message);
      }
    },
  };
}
