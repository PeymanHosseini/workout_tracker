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
    : currentWeekRows(weekStartDay);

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

/** Numeric columns can come back as strings; compare by value, not by representation. */
function sameEntry(a: EntryRow, b: EntryRow): boolean {
  return ENTRY_FIELDS.every((field) => {
    const x = a[field];
    const y = b[field];
    if (x === null || y === null) return x === y;
    return Number(x) === Number(y);
  });
}

const weekKey = (week: ArchivedWeekRow) => `${week.week_start}:${week.week_end}`;

/**
 * What actually changed since `baseline` — so a save touches only the days you edited
 * rather than rewriting the whole history (and rather than clobbering days another
 * device changed in the meantime).
 *
 * With no baseline (first save of a session, or after an offline start) deletes are
 * withheld: this copy can't tell "deleted here" from "added elsewhere", and losing a
 * day is worse than keeping a stale one.
 */
export function diffRows(
  baseline: RowSet | null,
  next: RowSet,
): {
  entryUpserts: EntryRow[];
  entryDeletes: string[];
  weekUpserts: ArchivedWeekRow[];
  weekDeletes: ArchivedWeekRow[];
  profileChanged: boolean;
} {
  const prevEntries = new Map((baseline?.entries ?? []).map((entry) => [entry.date, entry] as const));
  const nextEntries = new Map(next.entries.map((entry) => [entry.date, entry] as const));

  const entryUpserts = next.entries.filter((entry) => {
    const before = prevEntries.get(entry.date);
    return !before || !sameEntry(before, entry);
  });

  const entryDeletes = baseline
    ? [...prevEntries.keys()].filter((date) => !nextEntries.has(date))
    : [];

  const prevWeeks = new Map((baseline?.weeks ?? []).map((week) => [weekKey(week), week] as const));
  const nextWeeks = new Map(next.weeks.map((week) => [weekKey(week), week] as const));

  const weekUpserts = next.weeks.filter((week) => {
    const before = prevWeeks.get(weekKey(week));
    return !before || before.archived_at !== week.archived_at || before.week_start_day !== week.week_start_day;
  });

  const weekDeletes = baseline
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

  return { entryUpserts, entryDeletes, weekUpserts, weekDeletes, profileChanged };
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
