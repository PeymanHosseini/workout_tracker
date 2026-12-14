import {
  addDays,
  currentWeekRows,
  emptyRow,
  rowHasValues,
  summaryToArchivedWeek,
  toISODate,
  toNum,
  withinRule,
} from './calc';
import {
  DAYS_BY_JS_INDEX,
  FIELD_RULES,
  DEFAULT_GOAL,
  DEFAULT_LANGUAGE,
  DEFAULT_THEME,
  DEFAULT_WEEK_START,
} from './constants';
import type {
  ArchivedWeek,
  ArchiveViewMode,
  DayRow,
  Language,
  StoredData,
  ThemeMode,
  WeekStartDay,
} from './types';
import type { TrackerSnapshot } from './storage';

/** One tracked day, as stored. NULL (here: null) means "not tracked" — never 0. */
export type EntryRow = {
  date: string;
  burn: number | null;
  eat: number | null;
  protein: number | null;
  carb: number | null;
  fat: number | null;
  weight: number | null;
};

/** Week boundaries only; the days themselves are read back from `entries`. */
export type ArchivedWeekRow = {
  id?: string;
  week_start: string;
  week_end: string;
  week_start_day: string;
  archived_at: string;
};

export type ProfileRow = {
  goal_target_weight: number | null;
  goal_weekly_rate: number | null;
  theme: string;
  language: string;
  week_start_day: string;
  archive_view_mode: string;
  live_week_start: string | null;
  last_backup_at: string | null;
};

const num = (value: number | null): string => (value === null ? '' : String(value));

function dayNameFor(date: string): WeekStartDay {
  return DAYS_BY_JS_INDEX[new Date(`${date}T12:00:00`).getDay()];
}

/** Inclusive run of dates, capped so a corrupt range can't spin forever. */
export function datesBetween(start: string, end: string, max = 31): string[] {
  const out: string[] = [];
  let cursor = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(last.getTime())) return out;

  while (cursor <= last && out.length < max) {
    out.push(toISODate(cursor));
    cursor = addDays(cursor, 1);
  }
  return out;
}

export function entryToDayRow(entry: EntryRow | undefined, date: string): DayRow {
  const day = dayNameFor(date);
  if (!entry) return { ...emptyRow(day), date };
  return {
    day,
    date,
    burn: num(entry.burn),
    eat: num(entry.eat),
    protein: num(entry.protein),
    carb: num(entry.carb),
    fat: num(entry.fat),
    weight: num(entry.weight),
  };
}

/** A tracked day as a row, or null when nothing was logged (so we store no row at all). */
export function dayRowToEntry(row: DayRow): EntryRow | null {
  if (!row.date || !rowHasValues(row)) return null;
  // A value outside the database's limits (e.g. weight "7" while "76" is still being typed)
  // is held back rather than sent: the write would be refused and stall the sync.
  const valid = (field: keyof typeof FIELD_RULES) =>
    withinRule(row[field], FIELD_RULES[field]) ? toNum(row[field]) : null;
  return {
    date: row.date,
    burn: valid('burn'),
    eat: valid('eat'),
    protein: valid('protein'),
    carb: valid('carb'),
    fat: valid('fat'),
    weight: valid('weight'),
  };
}

/** Flatten the app's state into the rows to write. */
export function snapshotToRows(snapshot: TrackerSnapshot): {
  profile: ProfileRow;
  entries: EntryRow[];
  /** Dates the app now considers empty — their rows must be deleted, not left behind. */
  blankDates: string[];
  weeks: ArchivedWeekRow[];
} {
  const entries = new Map<string, EntryRow>();
  const blank = new Set<string>();

  // History first: a live-week row for the same date wins, since it's what's on screen.
  for (const week of snapshot.history) {
    for (const row of week.days) {
      const entry = dayRowToEntry(row);
      if (entry) entries.set(entry.date, entry);
      else if (row.date) blank.add(row.date);
    }
  }
  for (const row of snapshot.week) {
    const entry = dayRowToEntry(row);
    if (entry) {
      entries.set(entry.date, entry);
      blank.delete(entry.date);
    } else if (row.date) {
      blank.add(row.date);
    }
  }
  for (const date of entries.keys()) blank.delete(date);

  return {
    profile: {
      goal_target_weight: toNum(snapshot.goal.targetWeight),
      goal_weekly_rate: toNum(snapshot.goal.weeklyRate),
      theme: snapshot.theme,
      language: snapshot.language,
      week_start_day: snapshot.weekStartDay,
      archive_view_mode: snapshot.archiveViewMode,
      live_week_start: snapshot.week.find((row) => row.date)?.date ?? null,
      last_backup_at: snapshot.lastBackupAt ?? null,
    },
    entries: [...entries.values()],
    blankDates: [...blank],
    weeks: snapshot.history.map((week) => ({
      week_start: week.weekStart,
      week_end: week.weekEnd,
      week_start_day: week.weekStartDay,
      archived_at: week.archivedAt,
    })),
  };
}

/** Rebuild the app's state from stored rows. Averages are recomputed, never read back. */
export function rowsToSnapshot({
  profile,
  entries,
  weeks,
}: {
  profile: ProfileRow | null;
  entries: EntryRow[];
  weeks: ArchivedWeekRow[];
}): StoredData {
  const byDate = new Map(entries.map((entry) => [entry.date, entry] as const));
  const weekStartDay = (profile?.week_start_day as WeekStartDay) ?? DEFAULT_WEEK_START;

  const history: ArchivedWeek[] = weeks.map((week) => {
    const days = datesBetween(week.week_start, week.week_end).map((date) =>
      entryToDayRow(byDate.get(date), date),
    );
    return {
      ...summaryToArchivedWeek(
        days,
        (week.week_start_day as WeekStartDay) ?? weekStartDay,
        week.id ?? `${week.week_start}:${week.week_end}`,
        week.archived_at,
      ),
      weekStart: week.week_start,
      weekEnd: week.week_end,
    };
  });

  const liveStart = profile?.live_week_start ?? null;
  const week = liveStart
    ? datesBetween(liveStart, toISODate(addDays(new Date(`${liveStart}T12:00:00`), 6)), 7).map((date) =>
        entryToDayRow(byDate.get(date), date),
      )
    : // No live week saved yet: this calendar week, still filled from any rows already stored
      // (an import can arrive before the first save) — shown blank, they'd be cleared on save.
      currentWeekRows(weekStartDay).map((row) => entryToDayRow(byDate.get(row.date), row.date));

  return {
    goal: {
      targetWeight: num(profile?.goal_target_weight ?? null),
      weeklyRate: num(profile?.goal_weekly_rate ?? null) || DEFAULT_GOAL.weeklyRate,
    },
    theme: (profile?.theme as ThemeMode) ?? DEFAULT_THEME,
    language: (profile?.language as Language) ?? DEFAULT_LANGUAGE,
    lastBackupAt: profile?.last_backup_at ?? undefined,
    weekStartDay,
    archiveViewMode: (profile?.archive_view_mode as ArchiveViewMode) ?? 'weekly',
    week,
    history,
  };
}

/** The stored rows for one user, as written or as read back. */
export type RowSet = {
  profile: ProfileRow;
  entries: EntryRow[];
  weeks: ArchivedWeekRow[];
};

const ENTRY_FIELDS = ['burn', 'eat', 'protein', 'carb', 'fat', 'weight'] as const;

/** Numeric columns can come back as strings, so values are compared by number (`sameValue`). */
const weekKey = (week: ArchivedWeekRow) => `${week.week_start}:${week.week_end}`;

/** A change to one day: only the columns present are written; null clears one. */
export type EntryPatch = { date: string } & Partial<Record<EntryField, number | null>>;

type EntryField = (typeof ENTRY_FIELDS)[number];

const sameValue = (x: number | null, y: number | null) =>
  x === null || y === null ? x === y : Number(x) === Number(y);

/** The columns of `next` that differ from `before` (all set columns when there's no `before`). */
function entryPatch(before: EntryRow | undefined, next: EntryRow): EntryPatch | null {
  const patch: EntryPatch = { date: next.date };
  let changed = false;
  for (const field of ENTRY_FIELDS) {
    const value = next[field];
    // A day this copy has never seen: send only what was typed, so columns filled elsewhere
    // (another device, an Apple Health import) are left alone.
    if (!before ? value !== null : !sameValue(before[field], value)) {
      patch[field] = value;
      changed = true;
    }
  }
  return changed ? patch : null;
}

/**
 * The dates a snapshot shows: the live week and every archived week. Rows outside these
 * (e.g. a day imported from Apple Health before its week is on screen) are none of this
 * copy's business — it must neither diff against them nor delete them.
 */
export function shownDates(data: Pick<StoredData, 'week' | 'history'>): Set<string> {
  const dates = new Set<string>();
  for (const row of data.week ?? []) if (row.date) dates.add(row.date);
  for (const week of data.history ?? []) for (const row of week.days) if (row.date) dates.add(row.date);
  return dates;
}

/** A row set narrowed to the days a snapshot shows. */
export function withinDates(rows: RowSet, dates: Set<string>): RowSet {
  return { ...rows, entries: rows.entries.filter((entry) => dates.has(entry.date)) };
}

/**
 * What actually changed since `baseline` — so a save touches only the days you edited, and
 * within a day only the numbers you changed. A stale copy of a day therefore can't blank a
 * value that was imported or typed on another device since; a cleared day becomes nulls for
 * the columns this copy knew, and the database drops the row once nothing is left in it.
 *
 * `baseline` must be what this copy has shown, not everything on the server (see
 * `withinDates`). With `withholdDeletes` (the first save after an offline start) nothing is
 * cleared: this copy can't tell "deleted here" from "added elsewhere", and losing a day is
 * worse than keeping a stale one.
 */
export function diffRows(
  baseline: RowSet | null,
  next: RowSet,
  { withholdDeletes = !baseline }: { withholdDeletes?: boolean } = {},
): {
  entryPatches: EntryPatch[];
  weekUpserts: ArchivedWeekRow[];
  weekDeletes: ArchivedWeekRow[];
  profileChanged: boolean;
} {
  const prevEntries = new Map((baseline?.entries ?? []).map((entry) => [entry.date, entry] as const));
  const nextEntries = new Map(next.entries.map((entry) => [entry.date, entry] as const));

  const entryPatches: EntryPatch[] = [];
  for (const entry of next.entries) {
    const patch = entryPatch(prevEntries.get(entry.date), entry);
    if (patch) entryPatches.push(patch);
  }
  if (!withholdDeletes) {
    for (const [date, before] of prevEntries) {
      if (nextEntries.has(date)) continue;
      const patch: EntryPatch = { date };
      for (const field of ENTRY_FIELDS) if (before[field] !== null) patch[field] = null;
      entryPatches.push(patch);
    }
  }

  const prevWeeks = new Map((baseline?.weeks ?? []).map((week) => [weekKey(week), week] as const));
  const nextWeeks = new Map(next.weeks.map((week) => [weekKey(week), week] as const));

  const weekUpserts = next.weeks.filter((week) => {
    const before = prevWeeks.get(weekKey(week));
    return !before || before.archived_at !== week.archived_at || before.week_start_day !== week.week_start_day;
  });

  const weekDeletes = !withholdDeletes
    ? [...prevWeeks.entries()].filter(([key]) => !nextWeeks.has(key)).map(([, week]) => week)
    : [];

  const profileChanged =
    !baseline || (Object.keys(next.profile) as Array<keyof ProfileRow>).some((key) => {
      const a = baseline.profile[key];
      const b = next.profile[key];
      // `== null` covers undefined too: Number(undefined) is NaN, which never equals itself.
      if (a == null || b == null || typeof a === 'string' || typeof b === 'string') return a !== b;
      return Number(a) !== Number(b);
    });

  return { entryPatches, weekUpserts, weekDeletes, profileChanged };
}

/** Keep only the columns we store, so DB extras (user_id, updated_at) don't affect comparisons. */
export function normalizeEntry(row: Record<string, unknown>): EntryRow {
  const value = (key: string) => {
    const raw = row[key];
    return raw === null || raw === undefined ? null : Number(raw);
  };
  return {
    date: String(row.date),
    burn: value('burn'),
    eat: value('eat'),
    protein: value('protein'),
    carb: value('carb'),
    fat: value('fat'),
    weight: value('weight'),
  };
}
