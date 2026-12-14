import { parseStoredData } from './calc';
import { STORAGE_KEY } from './constants';
import type {
  ArchivedWeek,
  ArchiveViewMode,
  DayRow,
  Goal,
  Language,
  StoredData,
  ThemeMode,
  WeekStartDay,
} from './types';

/** Everything the app persists for one user. */
export type TrackerSnapshot = {
  goal: Goal;
  theme: ThemeMode;
  language: Language;
  lastBackupAt?: string;
  weekStartDay: WeekStartDay;
  archiveViewMode: ArchiveViewMode;
  week: DayRow[];
  history: ArchivedWeek[];
};

/**
 * The persistence boundary. Components never touch `localStorage` directly, so a
 * server-backed store (per-user rows behind auth) can be dropped in without changing
 * any component or anything in `lib/calc.ts`.
 *
 * `load` returns the raw stored shape — every field optional — because a store may
 * hold data written by an older version. Callers apply their own defaults.
 */
export interface TrackerStore {
  load(): Promise<StoredData | null>;
  save(snapshot: TrackerSnapshot): Promise<void>;
  /**
   * False while a save is waiting to reach the server. The app only re-reads (to pick up
   * changes from another device or an Apple Health import) when nothing is waiting, so a
   * re-read can never roll back an edit that hasn't landed yet. Absent = always idle.
   */
  isIdle?(): boolean;
}

/** Browser-local store: one JSON blob under STORAGE_KEY. Survives offline, never leaves the device. */
export const localStore: TrackerStore = {
  async load() {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? parseStoredData(JSON.parse(raw)) : null;
    } catch {
      // Corrupt or unreadable (private mode, blocked storage) — start fresh rather than throw.
      return null;
    }
  },

  async save(snapshot) {
    if (typeof window === 'undefined') return;
    // Let quota / private-mode failures reject so the caller can warn.
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  },
};
