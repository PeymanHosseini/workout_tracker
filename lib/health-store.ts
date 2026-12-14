import type { SupabaseClient } from '@supabase/supabase-js';
import { withTimeout } from './with-timeout';

/** A sync key as listed in Settings. The key itself is only ever shown once, when it's made. */
export type SyncKey = {
  id: string;
  name: string;
  /** First characters of the key ("ft_3a9c1e"), to tell keys apart. */
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export type HealthSettings = {
  /** Raw input string, like every number in the app: '' = not set. */
  restingKcal: string;
  keys: SyncKey[];
};

/** Settings → Apple Health: the resting kcal and the sync keys. Talks to Postgres directly (RLS). */
export type HealthSettingsStore = {
  load(): Promise<HealthSettings>;
  /** '' clears it, which stops burn from being filled in. */
  setRestingKcal(value: string): Promise<void>;
  /** Returns the new key — the only time it can be read. */
  createKey(name: string): Promise<string>;
  revokeKey(id: string): Promise<void>;
};

export function createHealthSettingsStore(client: SupabaseClient, userId: string): HealthSettingsStore {
  return {
    async load() {
      const [profile, keys] = await withTimeout(
        Promise.all([
          client.from('profiles').select('resting_kcal').eq('user_id', userId).maybeSingle(),
          client
            .from('api_tokens')
            .select('id, name, hint, created_at, last_used_at')
            .eq('user_id', userId)
            .is('revoked_at', null)
            .order('created_at', { ascending: false }),
        ]),
        'load',
      );
      const failure = profile.error ?? keys.error;
      if (failure) throw new Error(failure.message);

      const resting = (profile.data as { resting_kcal: number | null } | null)?.resting_kcal ?? null;
      return {
        restingKcal: resting === null ? '' : String(resting),
        keys: ((keys.data as Array<Record<string, string | null>>) ?? []).map((row) => ({
          id: String(row.id),
          name: String(row.name),
          hint: String(row.hint),
          createdAt: String(row.created_at),
          lastUsedAt: row.last_used_at,
        })),
      };
    },

    async setRestingKcal(value) {
      const number = value.trim() === '' ? null : Number(value);
      const write = await client.from('profiles').update({ resting_kcal: number }).eq('user_id', userId);
      if (write.error) throw new Error(write.error.message);
    },

    async createKey(name) {
      const { data, error } = await client.rpc('create_api_token', { p_name: name });
      if (error) throw new Error(error.message);
      return String(data);
    },

    async revokeKey(id) {
      const write = await client
        .from('api_tokens')
        .update({ revoked_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('id', id);
      if (write.error) throw new Error(write.error.message);
    },
  };
}
