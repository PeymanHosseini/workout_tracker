import {
  ALL_DAYS,
  DAYS_BY_JS_INDEX,
  FIELD_RULES,
  GOAL_RULES,
  DEFAULT_GOAL,
  DEFAULT_LANGUAGE,
  DEFAULT_THEME,
  KCAL_PER_KG,
  DEFAULT_DURATION_MINUTES,
  DEFAULT_REST_SECONDS,
  DURATION_OPTIONS,
  MUSCLE_GROUPS,
  NAME_MAX,
  NOTES_MAX,
  NUMERIC_FIELDS,
  REST_OPTIONS,
  SET_KINDS,
  SET_RULES,
  type NumberRule,
} from './constants';
import type {
  ArchivedWeek,
  Exercise,
  ExercisePoint,
  LastPerformance,
  MuscleStat,
  PreviousSet,
  Routine,
  SetKind,
  Workout,
  WorkoutExercise,
  WorkoutSession,
  WorkoutSet,
  WorkoutWeek,
  TrainingTotals,
  TrainingWeek,
  Goal,
  GoalProgress,
  TdeeEstimate,
  ArchiveViewMode,
  CalendarDay,
  DayPatch,
  DaySource,
  Language,
  DayRow,
  StoredData,
  ThemeMode,
  WeekStartDay,
  WeekSummary,
} from './types';
import type { CatalogExercise } from './exercise-catalog';

export function getOrderedDays(startDay: WeekStartDay): WeekStartDay[] {
  const startIndex = ALL_DAYS.indexOf(startDay);
  return [...ALL_DAYS.slice(startIndex), ...ALL_DAYS.slice(0, startIndex)];
}

export function emptyRow(day: WeekStartDay): DayRow {
  return { day, date: '', burn: '', eat: '', protein: '', carb: '', fat: '', weight: '' };
}

export function defaultWeek(startDay: WeekStartDay): DayRow[] {
  return getOrderedDays(startDay).map((day) => emptyRow(day));
}

/** Local "today" as YYYY-MM-DD. */
export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

/** First day of the week containing `date`, for the configured start day (noon-anchored). */
export function startOfWeek(date: Date, startDay: WeekStartDay): Date {
  const anchored = new Date(date);
  anchored.setHours(12, 0, 0, 0);
  const offset = getOrderedDays(startDay).indexOf(DAYS_BY_JS_INDEX[anchored.getDay()]);
  return addDays(anchored, -offset);
}

/** A blank week, pre-dated to the week that contains `today`. */
export function currentWeekRows(startDay: WeekStartDay, today: Date = new Date()): DayRow[] {
  const start = startOfWeek(today, startDay);
  return defaultWeek(startDay).map((row, i) => ({ ...row, date: toISODate(addDays(start, i)) }));
}

/** Arabic-Indic and Persian digits (and the Arabic decimal mark) as plain ASCII. */
function asciiDigits(text: string): string {
  return text
    .normalize('NFKC') // full-width １２３ → 123
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.');
}

/**
 * Reduce typed or pasted text to what a quantity can be: digits and, where the rule allows, a
 * single decimal point (a comma counts, for European keyboards). Everything else — letters,
 * signs, exponents, markup — is dropped, so a field can only ever hold a plain non-negative
 * number. Length is capped at what the rule's maximum needs.
 */
export function sanitizeNumber(raw: string, rule: NumberRule): string {
  let text = asciiDigits(String(raw ?? ''));
  const maxDigits = String(Math.floor(rule.max)).length;

  if (rule.decimals === 0) {
    // Whole numbers: "2,500" / "2.500" is a thousands separator; any other separator ends the number.
    text = text.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(/[.,].*$/, '');
    return text.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, maxDigits);
  }

  text = text.replace(/,/g, '.').replace(/[^\d.]/g, '');
  const [whole = '', ...rest] = text.split('.');
  const intPart = whole.replace(/^0+(?=\d)/, '').slice(0, maxDigits);
  if (rest.length === 0) return intPart;
  // Keep a trailing "." so "76." can become "76.4" as you type.
  return `${intPart || '0'}.${rest.join('').slice(0, rule.decimals)}`;
}

/**
 * For stored or imported values: accept only something that already is a plain number, and
 * blank out anything else — a file's "-5" or "1e9" must not quietly become a different value.
 */
export function cleanStoredNumber(value: unknown, rule: NumberRule): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const text = asciiDigits(String(value)).trim().replace(/,/g, '.');
  if (!/^\d+(\.\d+)?$/.test(text)) return '';
  const n = Number(text);
  if (!Number.isFinite(n) || n > rule.max) return '';
  return String(rule.decimals === 0 ? Math.round(n) : Number(n.toFixed(rule.decimals)));
}

/** Blank is fine (not tracked); otherwise the number must sit inside the rule. */
export function withinRule(value: string, rule: NumberRule): boolean {
  const n = toNum(value);
  return n === null || (n >= rule.min && n <= rule.max);
}

export function toNum(value: string): number | null {
  const n = Number(value);
  return Number.isFinite(n) && value.trim() !== '' ? n : null;
}

export function average(values: Array<number | null>): number | null {
  const filtered = values.filter((v): v is number => v !== null);
  if (!filtered.length) return null;
  return filtered.reduce((sum, value) => sum + value, 0) / filtered.length;
}

export function sum(values: Array<number | null>): number {
  return values.filter((v): v is number => v !== null).reduce((a, b) => a + b, 0);
}

/** Trailing moving average. Gaps (null) are skipped, not treated as zero. */
export function movingAverage(values: Array<number | null>, window: number): Array<number | null> {
  return values.map((_, i) => {
    const slice = values
      .slice(Math.max(0, i - window + 1), i + 1)
      .filter((v): v is number => v !== null);
    return slice.length ? slice.reduce((a, b) => a + b, 0) / slice.length : null;
  });
}

export function fmt(value: number | null, digits = 0): string {
  return value === null ? '—' : value.toFixed(digits);
}

export function fmtSigned(value: number | null, digits = 0): string {
  if (value === null) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;
}

export function fmtDate(d: string): string {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${parseInt(day, 10)}/${parseInt(m, 10)}/${y.slice(2)}`;
}

/** Short day + month for chart axes and lists, e.g. "17 Sep" (locale-aware). */
export function shortDate(date: string, locale = 'en-GB'): string {
  if (!date) return '—';
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

/** A date range as short as it can be: "6–12 Sept", or "30 Aug – 5 Sept" across months. */
export function shortDateRange(start: string, end: string, locale = 'en-GB'): string {
  if (!start || !end) return shortDate(start || end, locale);
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
  return format.formatRange(new Date(`${start}T12:00:00`), new Date(`${end}T12:00:00`));
}

export function monthLabelFromDate(date: string, locale = 'en-GB'): string {
  if (!date) return '—';
  const dt = new Date(`${date}T12:00:00`);
  return dt.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
}

/**
 * Calendar-style heading for a run of dates: "September 2026", or "Sep – Oct 2026" when the
 * week crosses a month, or "Dec 2026 – Jan 2027" when it crosses a year. Empty for no dates.
 */
export function weekMonthLabel(dates: string[], locale = 'en-GB'): string {
  const dated = dates.filter(Boolean);
  if (!dated.length) return '';
  const first = dated[0];
  const last = dated[dated.length - 1];
  const format = (d: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(locale, options);

  if (first.slice(0, 7) === last.slice(0, 7)) return format(first, { month: 'long', year: 'numeric' });
  if (first.slice(0, 4) === last.slice(0, 4)) {
    return `${format(first, { month: 'short' })} – ${format(last, { month: 'short', year: 'numeric' })}`;
  }
  return `${format(first, { month: 'short', year: 'numeric' })} – ${format(last, { month: 'short', year: 'numeric' })}`;
}

export function uid(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

export function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

export function toISODate(date: Date): string {
  // Format in local time so a noon-anchored date never shifts across the day boundary.
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Summarise a set of day rows. Blank cells are excluded (counted as "not tracked"),
 * never coerced to zero — so the average reflects only the days you actually logged.
 */
export function weekSummary(week: DayRow[]): WeekSummary {
  const burns = week.map((r) => toNum(r.burn));
  const eats = week.map((r) => toNum(r.eat));
  const deficits = week.map((_, i) => {
    const b = burns[i];
    const e = eats[i];
    return b !== null && e !== null ? b - e : null;
  });

  return {
    burn: average(burns),
    eat: average(eats),
    deficit: average(deficits),
    protein: average(week.map((r) => toNum(r.protein))),
    carb: average(week.map((r) => toNum(r.carb))),
    fat: average(week.map((r) => toNum(r.fat))),
    weight: average(week.map((r) => toNum(r.weight))),
  };
}

export function sortHistoryByDate(history: ArchivedWeek[]): ArchivedWeek[] {
  return [...history].sort((a, b) => {
    const aKey = a.weekStart || a.archivedAt;
    const bKey = b.weekStart || b.archivedAt;
    const primary = aKey.localeCompare(bKey);
    if (primary !== 0) return primary;
    return a.archivedAt.localeCompare(b.archivedAt);
  });
}

export function getFirstFilledWeight(rows: DayRow[]): string {
  return rows.find((row) => row.weight.trim() !== '')?.weight ?? '';
}

export function getLastFilledWeight(rows: DayRow[]): string {
  return [...rows].reverse().find((row) => row.weight.trim() !== '')?.weight ?? '';
}

/** Reorder rows for a new start day, preserving every day's data (including weight). */
export function reorderWeekRows(rows: DayRow[], startDay: WeekStartDay): DayRow[] {
  const byDay = new Map(rows.map((row) => [row.day, row] as const));
  return getOrderedDays(startDay).map((day) => byDay.get(day) ?? emptyRow(day));
}

/**
 * Switch the live week to a new start day. Rows keep their data by day name; if the week has
 * dates, they are re-laid out consecutively from the new first day so they stay in order
 * (anchored on the first dated row in the new order, e.g. Monday keeps its date).
 */
export function changeWeekStartDay(rows: DayRow[], startDay: WeekStartDay): DayRow[] {
  const reordered = reorderWeekRows(rows, startDay);
  const start = inferWeekStartDate(reordered, startDay);
  if (!start) return reordered;
  return reordered.map((row, i) => ({ ...row, date: toISODate(addDays(start, i)) }));
}

export function inferWeekStartDate(rows: DayRow[], startDay: WeekStartDay): Date | null {
  const orderedDays = getOrderedDays(startDay);
  const rowWithDate = rows.find((row) => row.date);
  if (!rowWithDate) return null;

  const date = new Date(`${rowWithDate.date}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;

  const offset = orderedDays.indexOf(rowWithDate.day);
  date.setDate(date.getDate() - Math.max(offset, 0));
  return date;
}

/**
 * Build the canonical archived rows. Blank numeric cells stay blank (not "0") so the
 * archived averages match what the live week showed. Dates are inferred where missing.
 */
export function buildArchivedWeek(rawWeek: DayRow[], startDay: WeekStartDay): DayRow[] {
  const orderedDays = getOrderedDays(startDay);
  const byDay = new Map(rawWeek.map((row) => [row.day, row] as const));
  const inferredStart = inferWeekStartDate(rawWeek, startDay);

  return orderedDays.map((day, index) => {
    const source = byDay.get(day) ?? emptyRow(day);
    const inferredDate = inferredStart ? toISODate(addDays(inferredStart, index)) : '';
    return {
      day,
      date: source.date || inferredDate,
      burn: source.burn,
      eat: source.eat,
      protein: source.protein,
      carb: source.carb,
      fat: source.fat,
      weight: source.weight,
    };
  });
}

export function summaryToArchivedWeek(
  days: DayRow[],
  startDay: WeekStartDay,
  id: string,
  archivedAt: string,
): ArchivedWeek {
  const s = weekSummary(days);
  return {
    id,
    weekStartDay: startDay,
    weekStart: days[0]?.date ?? '',
    weekEnd: days[days.length - 1]?.date ?? '',
    avgBurn: s.burn,
    avgEat: s.eat,
    avgDeficit: s.deficit,
    avgProtein: s.protein,
    avgCarb: s.carb,
    avgFat: s.fat,
    avgWeight: s.weight,
    days,
    archivedAt,
  };
}

function sameWeek(a: ArchivedWeek, b: ArchivedWeek): boolean {
  return a.weekStartDay === b.weekStartDay && a.weekStart === b.weekStart && a.weekEnd === b.weekEnd;
}

/**
 * Moves the live week forward until it holds `today`, archiving each week it leaves — empty ones
 * too, so their days stay on the calendar and can still be filled in (by hand, or by an Apple
 * Health import). Returns null when the live week already holds today (or has no dates).
 * Never invents values: every new week starts blank. More than `maxWeeks` behind (months away),
 * the remaining gap is skipped and the live week jumps straight to the current one.
 */
export function rollWeekForward(
  week: DayRow[],
  startDay: WeekStartDay,
  today: string,
  makeId: () => string,
  archivedAt: string,
  maxWeeks = 26,
): { archived: ArchivedWeek[]; week: DayRow[] } | null {
  const endOf = (rows: DayRow[]) => buildArchivedWeek(rows, startDay).at(-1)?.date ?? '';
  const firstEnd = endOf(week);
  if (!firstEnd || today <= firstEnd) return null;

  const archived: ArchivedWeek[] = [];
  let current = week;
  for (let i = 0; i < maxWeeks; i += 1) {
    const days = buildArchivedWeek(current, startDay);
    const end = days.at(-1)?.date ?? '';
    if (!end || today <= end) break;
    archived.push(summaryToArchivedWeek(days, startDay, makeId(), archivedAt));
    const start = addDays(new Date(`${end}T12:00:00`), 1);
    current = defaultWeek(startDay).map((row, index) => ({ ...row, date: toISODate(addDays(start, index)) }));
  }
  if (today > endOf(current)) current = currentWeekRows(startDay, new Date(`${today}T12:00:00`));

  return { archived, week: current };
}

export function mergeHistory(existing: ArchivedWeek[], incoming: ArchivedWeek[]): ArchivedWeek[] {
  const merged = [...existing];

  for (const item of incoming) {
    const normalized = migrateWeek(item);
    const index = merged.findIndex((row) => sameWeek(row, normalized));
    if (index === -1) merged.push(normalized);
    else merged[index] = normalized.archivedAt > merged[index].archivedAt ? normalized : merged[index];
  }

  return sortHistoryByDate(merged);
}

/**
 * Edit one day of an archived week and recompute that week's averages.
 * Identity fields (id, archivedAt, weekStart/End) are kept so ordering and de-duplication don't change.
 */
export function updateArchivedDay(
  history: ArchivedWeek[],
  weekId: string,
  dayIndex: number,
  patch: DayPatch,
): ArchivedWeek[] {
  return history.map((w) => {
    if (w.id !== weekId || !w.days[dayIndex]) return w;
    const days = w.days.map((row, i) => (i === dayIndex ? { ...row, ...patch } : row));
    return {
      ...summaryToArchivedWeek(days, w.weekStartDay, w.id, w.archivedAt),
      weekStart: w.weekStart,
      weekEnd: w.weekEnd,
    };
  });
}

/**
 * The swipeable calendar: consecutive 7-day pages ending with the live week, going back to the
 * earliest tracked day. Pages follow the calendar rather than how weeks happened to be archived
 * (older archives may start on a different weekday), and each day points at where its data is
 * stored so an edit can be written back. The live week wins if a date is in both.
 */
export function buildCalendarWeeks(history: ArchivedWeek[], liveWeek: DayRow[]): CalendarDay[][] {
  const sources = new Map<string, DaySource>();
  history.forEach((week) =>
    week.days.forEach((row, index) => {
      if (row.date) sources.set(row.date, { kind: 'archived', weekId: week.id, index });
    }),
  );
  liveWeek.forEach((row, index) => {
    if (row.date) sources.set(row.date, { kind: 'live', index });
  });

  const rowFor = (source: DaySource | null): DayRow | null => {
    if (!source) return null;
    if (source.kind === 'live') return liveWeek[source.index] ?? null;
    return history.find((w) => w.id === source.weekId)?.days[source.index] ?? null;
  };

  const cell = (date: string): CalendarDay => {
    const source = sources.get(date) ?? null;
    return { date, day: DAYS_BY_JS_INDEX[new Date(`${date}T12:00:00`).getDay()], row: rowFor(source), source };
  };

  // The live week is shown exactly as it is, in its own order.
  const livePage: CalendarDay[] = liveWeek.map((row, index) =>
    row.date
      ? { ...cell(row.date), row, source: { kind: 'live', index } }
      : { date: '', day: row.day, row, source: { kind: 'live', index } },
  );

  const liveStart = liveWeek.find((row) => row.date)?.date;
  const trackedDates = history.flatMap((w) => w.days.map((d) => d.date)).filter(Boolean).sort();
  if (!liveStart || !trackedDates.length) return [livePage];

  const earliest = trackedDates[0];
  const pages: CalendarDay[][] = [];
  let pageStart = addDays(new Date(`${liveStart}T12:00:00`), -7);
  // Stop once a whole page lies before the first tracked day (and never run away on bad data).
  while (toISODate(addDays(pageStart, 6)) >= earliest && pages.length < 520) {
    pages.unshift(Array.from({ length: 7 }, (_, i) => cell(toISODate(addDays(pageStart, i)))));
    pageStart = addDays(pageStart, -7);
  }
  return [...pages, livePage];
}

/**
 * Flatten history into one row per calendar date, newest archive wins on overlap.
 * Prevents double-counting when two archived weeks share a day.
 */
export function collectDailyRows(history: ArchivedWeek[]): DayRow[] {
  const byDate = new Map<string, { row: DayRow; archivedAt: string }>();
  for (const week of history) {
    for (const row of week.days) {
      if (!row.date) continue;
      const current = byDate.get(row.date);
      if (!current || week.archivedAt >= current.archivedAt) {
        byDate.set(row.date, { row, archivedAt: week.archivedAt });
      }
    }
  }
  return [...byDate.values()]
    .map((entry) => entry.row)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Days since the epoch for a YYYY-MM-DD string, anchored at noon. */
function dayNumber(date: string): number {
  return Math.round(new Date(`${date}T12:00:00`).getTime() / 86400000);
}

/** Rows dated within the last `windowDays` days, counted back from the latest dated row. */
export function rowsInLastDays(rows: DayRow[], windowDays: number): DayRow[] {
  const dated = rows.filter((r) => r.date);
  if (!dated.length) return [];
  const latest = Math.max(...dated.map((r) => dayNumber(r.date)));
  return dated.filter((r) => latest - dayNumber(r.date) < windowDays);
}

/**
 * Measured weight change in kg/week, from a least-squares fit over the most recent
 * `windowDays` of weigh-ins. Negative while losing. Null until there's enough spread
 * to fit a line (3+ weigh-ins spanning a week).
 */
export function weightSlopePerWeek(rows: DayRow[], windowDays = 28): number | null {
  const points = rows
    .filter((r) => r.date && toNum(r.weight) !== null)
    .map((r) => ({ x: dayNumber(r.date), y: toNum(r.weight) as number }))
    .filter((p) => Number.isFinite(p.x));
  if (points.length < 3) return null;

  const latest = points[points.length - 1].x;
  const recent = points.filter((p) => latest - p.x < windowDays);
  if (recent.length < 3) return null;

  const spread = recent[recent.length - 1].x - recent[0].x;
  if (spread < 7) return null;

  const n = recent.length;
  const meanX = recent.reduce((s, p) => s + p.x, 0) / n;
  const meanY = recent.reduce((s, p) => s + p.y, 0) / n;
  const varX = recent.reduce((s, p) => s + (p.x - meanX) ** 2, 0);
  if (varX === 0) return null;
  const covXY = recent.reduce((s, p) => s + (p.x - meanX) * (p.y - meanY), 0);
  return (covXY / varX) * 7;
}

/** Latest smoothed weight — the last value of the 7-day moving average over weigh-ins. */
export function smoothedWeight(rows: DayRow[]): number | null {
  const weights = rows.map((r) => toNum(r.weight));
  const trend = movingAverage(weights, 7).filter((v): v is number => v !== null);
  return trend.length ? trend[trend.length - 1] : null;
}

/** Where the cut stands against the goal, and when it lands at the current rate. */
export function goalProgress(rows: DayRow[], goal: Goal, today: Date = new Date()): GoalProgress {
  const target = toNum(goal.targetWeight);
  const targetRate = toNum(goal.weeklyRate);
  const current = smoothedWeight(rows);
  const start = rows.map((r) => toNum(r.weight)).find((v): v is number => v !== null) ?? null;
  const ratePerWeek = weightSlopePerWeek(rows);

  const toGo = current !== null && target !== null ? current - target : null;

  const losing = ratePerWeek !== null && ratePerWeek < 0;
  const weeksLeft = toGo !== null && toGo > 0 && losing ? toGo / -(ratePerWeek as number) : null;
  const etaDate = weeksLeft !== null ? toISODate(addDays(startOfDay(today), Math.round(weeksLeft * 7))) : null;

  const span = start !== null && target !== null ? start - target : null;
  const percent =
    span !== null && span !== 0 && current !== null
      ? Math.max(0, Math.min(100, ((start as number) - current) / span * 100))
      : null;

  return {
    target,
    current,
    start,
    toGo,
    ratePerWeek,
    targetRate,
    weeksLeft,
    etaDate,
    percent,
    onTrack: ratePerWeek === null || targetRate === null ? null : -ratePerWeek >= targetRate,
  };
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  return d;
}

/**
 * Maintenance calories implied by what you actually ate and what the scale actually did:
 * TDEE = average intake + the energy the trend says you pulled from storage. More honest
 * than a watch's burn number, which is an estimate of its own.
 */
export function estimateTdee(rows: DayRow[], windowDays = 28): TdeeEstimate {
  const dated = rows.filter((r) => r.date);
  const latest = dated.length ? dayNumber(dated[dated.length - 1].date) : null;
  const window = latest === null ? [] : dated.filter((r) => latest - dayNumber(r.date) < windowDays);

  const eats = window.map((r) => toNum(r.eat)).filter((v): v is number => v !== null);
  const avgEat = average(eats);
  const perWeek = weightSlopePerWeek(window, windowDays);

  // Too few logged meals and the average isn't representative of the window.
  const tdee =
    avgEat === null || perWeek === null || eats.length < 10
      ? null
      : avgEat - (perWeek / 7) * KCAL_PER_KG;

  return { tdee, days: eats.length, avgEat, kgPerWeek: perWeek };
}

/** Consecutive logged days ending today — today not being logged yet doesn't break it. */
export function loggingStreak(rows: DayRow[], today: Date = new Date()): number {
  const logged = new Set(rows.filter(rowHasValues).map((r) => r.date));
  const cursor = new Date(today);
  cursor.setHours(12, 0, 0, 0);
  if (!logged.has(toISODate(cursor))) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (logged.has(toISODate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Whole days between an ISO timestamp and now; null when never set or unparseable. */
export function daysSince(iso: string | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  return Math.floor((now.getTime() - then) / 86400000);
}

/**
 * Y axis for the weight chart: hugs the data (1 kg of headroom) so a month of slow loss is
 * still visible, with whole-number ticks at a round step (1, 2, 5 or 10 kg), at most 6 of them.
 */
export function buildWeightAxis(values: number[]) {
  if (!values.length) {
    return { domain: [60, 90] as [number, number], ticks: [60, 70, 80, 90] };
  }

  const low = Math.min(...values) - 1;
  const high = Math.max(...values) + 1;
  const step = [1, 2, 5, 10, 20].find((s) => (high - low) / s <= 5) ?? 50;
  const lower = Math.floor(low / step) * step;
  const upper = Math.ceil(high / step) * step;

  const ticks: number[] = [];
  for (let v = lower; v <= upper; v += step) ticks.push(v);
  return { domain: [lower, upper] as [number, number], ticks };
}

/** One month of the history list: the archived weeks that start in it, newest first. */
export type HistoryMonth = { key: string; label: string; weeks: ArchivedWeek[] };

/** Archived weeks grouped by the month they start in, newest month first. */
export function groupWeeksByStartMonth(history: ArchivedWeek[], locale = 'en-GB'): HistoryMonth[] {
  const months = new Map<string, HistoryMonth>();
  for (const week of sortHistoryByDate(history).reverse()) {
    const key = week.weekStart.slice(0, 7);
    if (!key) continue;
    const month = months.get(key) ?? { key, label: monthLabelFromDate(week.weekStart, locale), weeks: [] };
    month.weeks.push(week);
    months.set(key, month);
  }
  return [...months.values()];
}

function isDayRow(value: unknown): value is DayRow {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return typeof r.day === 'string' && (ALL_DAYS as string[]).includes(r.day);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Rebuild a stored/imported day from validated parts only: a known day name, a real
 * YYYY-MM-DD date (or blank), and numeric fields that pass the same filter as typing.
 * Unknown keys are dropped. A file can't smuggle text into a number field this way.
 */
function normalizeDayRow(raw: DayRow): DayRow {
  const r = raw as unknown as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
  const date = text(r.date);
  const clean = (field: keyof typeof FIELD_RULES) => cleanStoredNumber(r[field], FIELD_RULES[field]);
  return {
    day: raw.day,
    date: ISO_DATE.test(date) && !Number.isNaN(new Date(`${date}T12:00:00`).getTime()) ? date : '',
    burn: clean('burn'),
    eat: clean('eat'),
    protein: clean('protein'),
    carb: clean('carb'),
    fat: clean('fat'),
    weight: clean('weight'),
  };
}

/** Normalise an arbitrary stored/imported object into a valid ArchivedWeek. */
export function migrateWeek(raw: unknown): ArchivedWeek {
  const w = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const days = Array.isArray(w.days) ? (w.days.filter(isDayRow) as DayRow[]).map(normalizeDayRow) : [];
  const summary = weekSummary(days);
  const num = (v: unknown, fallback: number | null) =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;

  const legacyWeight = num(w.avgWeight, num(w.sundayWeight, summary.weight));

  return {
    id: typeof w.id === 'string' && w.id ? w.id : uid(),
    weekStartDay: (ALL_DAYS as string[]).includes(w.weekStartDay as string)
      ? (w.weekStartDay as WeekStartDay)
      : 'Sunday',
    weekStart: typeof w.weekStart === 'string' ? w.weekStart : days[0]?.date ?? '',
    weekEnd: typeof w.weekEnd === 'string' ? w.weekEnd : days[days.length - 1]?.date ?? '',
    avgBurn: num(w.avgBurn, summary.burn),
    avgEat: num(w.avgEat, summary.eat),
    avgDeficit: num(w.avgDeficit, summary.deficit),
    avgProtein: num(w.avgProtein, summary.protein),
    avgCarb: num(w.avgCarb, summary.carb),
    avgFat: num(w.avgFat, summary.fat),
    avgWeight: legacyWeight,
    days,
    archivedAt:
      typeof w.archivedAt === 'string' && w.archivedAt ? w.archivedAt : new Date().toISOString(),
  };
}

/** Validate + normalise an imported/stored blob. Returns null when it isn't usable. */
export function parseStoredData(raw: unknown): StoredData | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;

  if (r.history !== undefined && !Array.isArray(r.history)) return null;
  if (r.week !== undefined && !Array.isArray(r.week)) return null;

  const history = Array.isArray(r.history) ? r.history.map(migrateWeek) : [];
  const week = Array.isArray(r.week) ? (r.week.filter(isDayRow) as DayRow[]).map(normalizeDayRow) : undefined;
  const weekStartDay = (ALL_DAYS as string[]).includes(r.weekStartDay as string)
    ? (r.weekStartDay as WeekStartDay)
    : undefined;
  const rawGoal = (typeof r.goal === 'object' && r.goal !== null ? r.goal : {}) as Record<string, unknown>;
  const goal: Goal = {
    targetWeight:
      typeof rawGoal.targetWeight === 'string' ? cleanStoredNumber(rawGoal.targetWeight, GOAL_RULES.targetWeight) : '',
    weeklyRate:
      typeof rawGoal.weeklyRate === 'string'
        ? cleanStoredNumber(rawGoal.weeklyRate, GOAL_RULES.weeklyRate)
        : DEFAULT_GOAL.weeklyRate,
  };
  const archiveViewMode: ArchiveViewMode | undefined =
    r.archiveViewMode === 'weekly' || r.archiveViewMode === 'monthly'
      ? (r.archiveViewMode as ArchiveViewMode)
      : undefined;

  const lastBackupAt = typeof r.lastBackupAt === 'string' ? r.lastBackupAt : undefined;
  const theme: ThemeMode =
    r.theme === 'light' || r.theme === 'dark' || r.theme === 'system' ? r.theme : DEFAULT_THEME;
  const language: Language =
    r.language === 'en' || r.language === 'de' || r.language === 'es' || r.language === 'tr'
      ? r.language
      : DEFAULT_LANGUAGE;

  return { goal, theme, language, lastBackupAt, weekStartDay, archiveViewMode, week, history };
}

/** True when the row holds at least one logged value (a date alone doesn't count). */
/**
 * How much of a day is filled in, for the dot on the calendar: `complete` means every daily
 * number is there, `partial` means the day was started and something is still blank.
 *
 * A weigh-in doesn't count towards `total`: you weigh in when you feel like it (invariant 5), so
 * a missing weight must never make a day look unfinished — though a day with *only* a weigh-in is
 * still `partial`, because the day itself hasn't been logged.
 */
export function dayFill(row: DayRow): { filled: number; total: number; state: 'empty' | 'partial' | 'complete' } {
  const filled = NUMERIC_FIELDS.filter((field) => row[field].trim() !== '').length;
  const total = NUMERIC_FIELDS.length;
  const state = filled === total ? 'complete' : filled > 0 || row.weight.trim() ? 'partial' : 'empty';
  return { filled, total, state };
}

/** The daily numbers still blank on a day that was started. */
export function missingFields(row: DayRow) {
  return NUMERIC_FIELDS.filter((field) => row[field].trim() === '');
}

export function rowHasValues(row: DayRow): boolean {
  return Boolean(
    row.burn.trim() || row.eat.trim() || row.protein.trim() || row.carb.trim() || row.fat.trim() || row.weight.trim(),
  );
}

/**
 * Archived days plus the live week's dated rows, so today's entries show up in trends
 * before the week is archived. An archived day wins if both cover the same date.
 */
export function collectDailyRowsWithLive(history: ArchivedWeek[], liveWeek: DayRow[]): DayRow[] {
  const archived = collectDailyRows(history);
  const seen = new Set(archived.map((row) => row.date));
  const live = liveWeek.filter((row) => row.date && !seen.has(row.date));
  return [...archived, ...live].sort((a, b) => a.date.localeCompare(b.date));
}

export function rowHasData(row: DayRow): boolean {
  return Boolean(
    row.date ||
      row.burn.trim() ||
      row.eat.trim() ||
      row.protein.trim() ||
      row.carb.trim() ||
      row.fat.trim() ||
      row.weight.trim(),
  );
}

// ── Workouts ──────────────────────────────────────────────────────────────

/**
 * How names are compared: trimmed, inner spaces collapsed, case- and accent-insensitive. Matches
 * the database's unique index on lower(btrim(name)) closely enough to catch duplicates before
 * the insert is refused.
 */
export function normalizeName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** A name as it should be stored: trimmed, single-spaced, within the length limit. */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

/** Any exercise with this name, archived ones included (they still hold the name in the DB). */
export function findExerciseByName(exercises: Exercise[], name: string): Exercise | undefined {
  const wanted = normalizeName(name);
  return wanted ? exercises.find((e) => normalizeName(e.name) === wanted) : undefined;
}

/** Every word of the query must appear somewhere in the name, in any order. */
function matchesQuery(name: string, query: string): boolean {
  const haystack = normalizeName(name);
  return normalizeName(query)
    .split(' ')
    .every((word) => haystack.includes(word));
}

/** The user's visible exercises matching a search, alphabetically. */
export function searchExercises(exercises: Exercise[], query: string): Exercise[] {
  return exercises
    .filter((e) => !e.archivedAt && matchesQuery(e.name, query))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Catalogue entries to offer in the picker, leaving out ones the user already has (by catalogue
 * id or by name). With no query, the popular list in its own order; otherwise matches, strength
 * exercises first.
 */
export function catalogSuggestions(
  catalog: CatalogExercise[],
  exercises: Exercise[],
  query: string,
  popularIds: string[],
  limit = 40,
): CatalogExercise[] {
  const ownedIds = new Set(exercises.map((e) => e.catalogId).filter(Boolean));
  const ownedNames = new Set(exercises.map((e) => normalizeName(e.name)));
  const available = (c: CatalogExercise) => !ownedIds.has(c.id) && !ownedNames.has(normalizeName(c.name));
  if (!normalizeName(query)) {
    const byId = new Map(catalog.map((c) => [c.id, c]));
    return popularIds.flatMap((id) => {
      const c = byId.get(id);
      return c && available(c) ? [c] : [];
    });
  }
  const rank = (c: CatalogExercise) => (c.category === 'strength' ? 0 : c.category === 'stretching' ? 2 : 1);
  return catalog
    .filter((c) => available(c) && matchesQuery(c.name, query))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** The picture id for an exercise: its stored link, or a catalogue entry with the same name. */
export function resolveCatalogId(exercise: Pick<Exercise, 'name' | 'catalogId'>, catalog: CatalogExercise[] | null) {
  if (exercise.catalogId) return exercise.catalogId;
  const name = normalizeName(exercise.name);
  return catalog?.find((c) => normalizeName(c.name) === name)?.id ?? null;
}

/** A copy of the list with one item moved; out-of-range moves return the list unchanged. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** "90 s", "2 min", "2:30 min". Null (no timer) is left to the caller to label. */
export function formatRest(seconds: number): { value: string; unit: 's' | 'min' } {
  if (seconds < 60) return { value: String(seconds), unit: 's' };
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return { value: rest ? `${minutes}:${String(rest).padStart(2, '0')}` : String(minutes), unit: 'min' };
}

/**
 * A v4 UUID for a new database row. `crypto.randomUUID` only exists in secure contexts, so a
 * phone opening the dev server over the LAN (plain http) falls back to getRandomValues.
 */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function' && globalThis.isSecureContext !== false) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// ── Logging a workout ─────────────────────────────────────────────────────

export function emptySet(id: string = newId()): WorkoutSet {
  return { id, kind: 'normal', weightKg: '', reps: '', completed: false };
}

export function workoutExercise(exerciseId: string, restSeconds: number | null, setCount: number): WorkoutExercise {
  return {
    id: newId(),
    exerciseId,
    notes: '',
    restSeconds,
    sets: Array.from({ length: Math.max(1, setCount) }, () => emptySet()),
  };
}

/**
 * A fresh workout: the routine's exercises with blank sets — nothing is filled in for the user.
 * `day` logs it for an earlier date, keeping the current time of day so it reads naturally.
 */
export function startWorkout(routine: Routine | null, name: string, now: Date, day?: string): Workout {
  const startedAt = day ? new Date(`${day}T12:00:00`) : now;
  if (day) startedAt.setHours(now.getHours(), now.getMinutes(), 0, 0);
  return {
    id: newId(),
    routineId: routine?.id ?? null,
    name: cleanName(routine?.name ?? name) || name,
    startedAt: startedAt.toISOString(),
    finishedAt: null,
    notes: '',
    exercises: (routine?.exercises ?? []).map((e) => workoutExercise(e.exerciseId, e.restSeconds, e.targetSets)),
  };
}

/**
 * Ticking a set. A blank field takes the value shown as "Previous" — the user saw it and
 * confirmed it by ticking; a field they typed into is never changed. Unticking changes nothing.
 */
export function toggleSetDone(set: WorkoutSet, previous: PreviousSet | undefined): WorkoutSet {
  if (set.completed) return { ...set, completed: false };
  const fill = (value: string, prev: number | null | undefined) =>
    value.trim() === '' && prev !== null && prev !== undefined ? String(prev) : value;
  return {
    ...set,
    weightKg: fill(set.weightKg, previous?.weightKg),
    reps: fill(set.reps, previous?.reps),
    completed: true,
  };
}

/** A set that counts towards the numbers: ticked, and not a warm-up. */
export const isWorkingSet = (set: WorkoutSet) => set.completed && set.kind !== 'warmup';

/**
 * The ticked sets that count — warm-ups are left out of every total, record and "previous",
 * the way a lifter counts them.
 */
export function completedSets(workout: Workout): WorkoutSet[] {
  return workout.exercises.flatMap((e) => e.sets.filter(isWorkingSet));
}

/**
 * What a set is called in its exercise: working sets are numbered, the rest wear a letter
 * (W warm-up, D drop, F failure), so the numbering isn't thrown off by warm-ups.
 */
export function setLabels(sets: WorkoutSet[]): string[] {
  let working = 0;
  return sets.map((set) => {
    if (set.kind === 'warmup') return 'W';
    if (set.kind === 'drop') return 'D';
    if (set.kind === 'failure') return 'F';
    working += 1;
    return String(working);
  });
}

/** kg × reps over completed sets that have both; a bodyweight set adds nothing rather than 0 × reps. */
export function workoutVolume(workout: Workout): number {
  return completedSets(workout).reduce((total, s) => {
    const kg = toNum(s.weightKg);
    const reps = toNum(s.reps);
    return kg !== null && reps !== null ? total + kg * reps : total;
  }, 0);
}

/** "12:04" under an hour, "1:05:09" after. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Whole seconds left on a rest timer (rounded up, so it reads 0 only once it's over). */
export function restRemaining(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

const numOrNull = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** `last_performance` rows → the last session per exercise, sets in order. */
export function groupPreviousSets(
  rows: Array<{ exercise_id: string; finished_at: string; set_position: number; weight_kg: unknown; reps: unknown }>,
): Record<string, LastPerformance> {
  const out: Record<string, LastPerformance> = {};
  [...rows]
    .sort((a, b) => a.set_position - b.set_position)
    .forEach((row) => {
      const entry = (out[row.exercise_id] ??= { finishedAt: row.finished_at, sets: [] });
      entry.sets.push({ weightKg: numOrNull(row.weight_kg), reps: numOrNull(row.reps) });
    });
  return out;
}

/**
 * The set to beat: the heaviest weight, then the most reps at it. Bodyweight sets (no weight)
 * only count when no set has a weight. Null when no set has any number.
 */
export function bestSet(sets: PreviousSet[]): PreviousSet | null {
  const weighted = sets.filter((s) => s.weightKg !== null);
  const pool = weighted.length ? weighted : sets.filter((s) => s.reps !== null);
  if (!pool.length) return null;
  return pool.reduce((best, s) =>
    (s.weightKg ?? 0) > (best.weightKg ?? 0) ||
    ((s.weightKg ?? 0) === (best.weightKg ?? 0) && (s.reps ?? 0) > (best.reps ?? 0))
      ? s
      : best,
  );
}

/**
 * Progressive overload: two ways to beat last time's best set — one more rep at the same
 * weight, or the next plate step (+2.5 kg) at the same reps. Bodyweight: one more rep.
 */
export function overloadTargets(best: PreviousSet | null): PreviousSet[] {
  if (!best || best.reps === null) return [];
  if (best.weightKg === null || best.weightKg === 0) return [{ weightKg: best.weightKg, reps: best.reps + 1 }];
  return [
    { weightKg: best.weightKg, reps: best.reps + 1 },
    { weightKg: Math.round((best.weightKg + 2.5) * 100) / 100, reps: best.reps },
  ];
}

/** Completed working sets of a saved workout as numbers, for bestSet and summaries. */
export function workoutSetNumbers(sets: WorkoutSet[]): PreviousSet[] {
  return sets
    .filter(isWorkingSet)
    .map((s) => ({ weightKg: toNum(s.weightKg), reps: toNum(s.reps) }));
}

/** Milliseconds between start and finish; null while unfinished or for a broken record. */
export function workoutDuration(workout: Workout): number | null {
  if (!workout.finishedAt) return null;
  const ms = Date.parse(workout.finishedAt) - Date.parse(workout.startedAt);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

/**
 * Finished workouts grouped by the week they started in (using the user's week start, in local
 * time), newest week first. Weeks without a workout are left out.
 */
export function groupWorkoutsByWeek(workouts: Workout[], startDay: WeekStartDay): WorkoutWeek[] {
  const weeks = new Map<string, WorkoutWeek>();
  [...workouts]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .forEach((workout) => {
      const start = startOfWeek(new Date(workout.startedAt), startDay);
      const key = toISODate(start);
      const week = weeks.get(key) ?? { start: key, end: toISODate(addDays(start, 6)), workouts: [] };
      week.workouts.push(workout);
      weeks.set(key, week);
    });
  return [...weeks.values()].sort((a, b) => b.start.localeCompare(a.start));
}

/** Whole weeks between the week containing `date` and the current one (0 = this week). */
export function weeksAgo(weekStart: string, startDay: WeekStartDay, today: Date = new Date()): number {
  const current = startOfWeek(today, startDay);
  const start = new Date(`${weekStart}T12:00:00`);
  return Math.round((current.getTime() - start.getTime()) / (7 * 86_400_000));
}

/** "80 × 8", "× 12" (bodyweight), or "" when nothing was logged. */
export function formatPrevious(prev: PreviousSet | undefined): string {
  if (!prev || (prev.weightKg === null && prev.reps === null)) return '';
  const kg = prev.weightKg === null ? '' : `${prev.weightKg}`;
  const reps = prev.reps === null ? '' : `${prev.reps}`;
  return kg && reps ? `${kg} × ${reps}` : kg ? `${kg} kg` : `× ${reps}`;
}

/**
 * What gets saved on Finish: only ticked sets, only exercises that have one, numbers checked
 * against SET_RULES (an out-of-range value is dropped to blank, as the database would refuse
 * it). Null when nothing was completed.
 */
export function workoutToSave(workout: Workout, finishedAt: Date) {
  const clean = (value: string, rule: NumberRule) => {
    const n = toNum(value);
    return n !== null && withinRule(value, rule) ? n : null;
  };
  const exercises = workout.exercises
    .map((e) => ({
      exercise_id: e.exerciseId,
      notes: e.notes.slice(0, NOTES_MAX),
      sets: e.sets
        .filter((s) => s.completed)
        .map((s) => ({
          kind: s.kind,
          weight_kg: clean(s.weightKg, SET_RULES.weightKg),
          reps: clean(s.reps, SET_RULES.reps),
          completed: true,
        })),
    }))
    .filter((e) => e.sets.length > 0);
  if (!exercises.length) return null;

  const started = new Date(workout.startedAt);
  // A device clock that jumped backwards must not produce finished < started (the DB refuses it).
  const finished = finishedAt < started ? started : finishedAt;
  return {
    id: workout.id,
    routine_id: workout.routineId,
    name: cleanName(workout.name) || 'Workout',
    started_at: started.toISOString(),
    finished_at: finished.toISOString(),
    notes: workout.notes.slice(0, NOTES_MAX),
    exercises,
  };
}

/**
 * The workout in progress, as mirrored to the server so another device can pick it up: every set
 * (ticked or not) and `finished_at` null. Finishing later replaces it with the ticked sets only.
 */
export function workoutToSync(workout: Workout) {
  const clean = (value: string, rule: NumberRule) => {
    const n = toNum(value);
    return n !== null && withinRule(value, rule) ? n : null;
  };
  return {
    id: workout.id,
    routine_id: workout.routineId,
    name: cleanName(workout.name) || 'Workout',
    started_at: new Date(workout.startedAt).toISOString(),
    finished_at: null,
    notes: workout.notes.slice(0, NOTES_MAX),
    exercises: workout.exercises.map((e) => ({
      exercise_id: e.exerciseId,
      notes: e.notes.slice(0, NOTES_MAX),
      rest_seconds: e.restSeconds,
      sets: e.sets.map((s) => ({
        kind: s.kind,
        weight_kg: clean(s.weightKg, SET_RULES.weightKg),
        reps: clean(s.reps, SET_RULES.reps),
        completed: s.completed,
      })),
    })),
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const str = (v: unknown, max = NOTES_MAX) => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * Validate a session read back from localStorage. Anything malformed is dropped (a broken
 * session returns null) and numbers go through the same cleaning as imported tracker data.
 */
export function parseWorkoutSession(raw: unknown): WorkoutSession | null {
  if (!isObject(raw) || !isObject(raw.workout)) return null;
  const w = raw.workout;
  if (!isUuid(w.id) || typeof w.startedAt !== 'string' || Number.isNaN(Date.parse(w.startedAt))) return null;
  if (!Array.isArray(w.exercises)) return null;

  const exercises: WorkoutExercise[] = w.exercises.filter(isObject).flatMap((e) => {
    if (!isUuid(e.exerciseId) || !Array.isArray(e.sets)) return [];
    const rest = numOrNull(e.restSeconds);
    const sets: WorkoutSet[] = e.sets.filter(isObject).map((s) => ({
      id: typeof s.id === 'string' ? s.id : newId(),
      kind: SET_KINDS.includes(s.kind as SetKind) ? (s.kind as SetKind) : 'normal',
      weightKg: cleanStoredNumber(s.weightKg, SET_RULES.weightKg),
      reps: cleanStoredNumber(s.reps, SET_RULES.reps),
      completed: s.completed === true,
    }));
    return [
      {
        id: typeof e.id === 'string' ? e.id : newId(),
        exerciseId: e.exerciseId,
        notes: str(e.notes),
        restSeconds: REST_OPTIONS.includes(rest) ? rest : DEFAULT_REST_SECONDS,
        sets,
      },
    ];
  });

  const finishedAt = typeof w.finishedAt === 'string' && !Number.isNaN(Date.parse(w.finishedAt)) ? w.finishedAt : null;
  const restEndsAt = numOrNull(raw.restEndsAt);
  const durationMinutes = numOrNull(raw.durationMinutes);
  return {
    backdated: raw.backdated === true,
    durationMinutes:
      durationMinutes !== null && DURATION_OPTIONS.includes(durationMinutes) ? durationMinutes : DEFAULT_DURATION_MINUTES,
    workout: {
      id: w.id,
      routineId: isUuid(w.routineId) ? w.routineId : null,
      name: str(w.name, NAME_MAX),
      startedAt: w.startedAt,
      finishedAt,
      notes: str(w.notes),
      exercises,
    },
    restEndsAt,
    restTotal: numOrNull(raw.restTotal) ?? 0,
  };
}

/** A workout as it's stored after Finish: ticked sets only, exercises without one dropped. */
export function onlyCompleted(workout: Workout): Workout {
  return {
    ...workout,
    exercises: workout.exercises
      .map((e) => ({ ...e, sets: e.sets.filter((s) => s.completed) }))
      .filter((e) => e.sets.length > 0),
  };
}

// ── Training progress ─────────────────────────────────────────────────────

const DAY_MS = 86_400_000;

/** Estimated one-rep max (Epley). A single rep is the weight itself. */
export function epley(kg: number, reps: number): number {
  return reps <= 1 ? kg : kg * (1 + reps / 30);
}

/** Workouts that started within the last `days` days (all of them for null). */
export function workoutsInLastDays(workouts: Workout[], days: number | null, now: Date = new Date()): Workout[] {
  if (days === null) return workouts;
  const since = now.getTime() - days * DAY_MS;
  return workouts.filter((w) => Date.parse(w.startedAt) >= since);
}

export function trainingTotals(workouts: Workout[]): TrainingTotals {
  return workouts.reduce<TrainingTotals>(
    (acc, w) => ({
      workouts: acc.workouts + 1,
      sets: acc.sets + completedSets(w).length,
      volume: acc.volume + workoutVolume(w),
      durationMs: acc.durationMs + (workoutDuration(w) ?? 0),
    }),
    { workouts: 0, sets: 0, volume: 0, durationMs: 0 },
  );
}

/**
 * Weeks the range covers, for "per week" rates. Counted from the first workout when that is
 * later than the range start, so a new user's first week isn't averaged over three months.
 */
export function weeksCovered(workouts: Workout[], days: number | null, now: Date = new Date()): number {
  if (!workouts.length) return 1;
  const first = Math.min(...workouts.map((w) => Date.parse(w.startedAt)));
  const start = days === null ? first : Math.max(first, now.getTime() - days * DAY_MS);
  return Math.max(1, Math.ceil((now.getTime() - start) / (7 * DAY_MS)));
}

/**
 * Totals per week, oldest first, from the week of `since` (or of the first workout) through the
 * current week — weeks without training are included as zeros, so gaps show.
 */
export function weeklyTraining(
  workouts: Workout[],
  startDay: WeekStartDay,
  since: Date | null,
  now: Date = new Date(),
): TrainingWeek[] {
  if (!workouts.length && !since) return [];
  const firstWorkout = workouts.length ? new Date(Math.min(...workouts.map((w) => Date.parse(w.startedAt)))) : now;
  const from = startOfWeek(since ?? firstWorkout, startDay);
  const weeks = new Map<string, TrainingWeek>();
  for (let cursor = from; cursor <= now; cursor = addDays(cursor, 7)) {
    const key = toISODate(cursor);
    weeks.set(key, { start: key, workouts: 0, sets: 0, volume: 0 });
  }
  workouts.forEach((w) => {
    const week = weeks.get(toISODate(startOfWeek(new Date(w.startedAt), startDay)));
    if (!week) return;
    week.workouts += 1;
    week.sets += completedSets(w).length;
    week.volume += workoutVolume(w);
  });
  return [...weeks.values()];
}

const muscleOf = (exercise: Exercise | undefined): string =>
  exercise?.muscleGroup && (MUSCLE_GROUPS as readonly string[]).includes(exercise.muscleGroup)
    ? exercise.muscleGroup
    : 'other';

/** Sets, volume and frequency per muscle group, most-trained first. */
export function muscleGroupStats(workouts: Workout[], exercises: Map<string, Exercise>): MuscleStat[] {
  const groups = new Map<string, MuscleStat & { sessionIds: Set<string>; byExercise: Map<string, { sessions: Set<string>; sets: number }> }>();
  workouts.forEach((w) => {
    w.exercises.forEach((e) => {
      const done = e.sets.filter(isWorkingSet);
      if (!done.length) return;
      const group = muscleOf(exercises.get(e.exerciseId));
      const stat =
        groups.get(group) ??
        { group, sessions: 0, sets: 0, volume: 0, lastTrained: w.startedAt, exercises: [], sessionIds: new Set(), byExercise: new Map() };
      stat.sessionIds.add(w.id);
      stat.sets += done.length;
      stat.volume += done.reduce((sum, s) => {
        const kg = toNum(s.weightKg);
        const reps = toNum(s.reps);
        return kg !== null && reps !== null ? sum + kg * reps : sum;
      }, 0);
      if (w.startedAt > stat.lastTrained) stat.lastTrained = w.startedAt;
      const ex = stat.byExercise.get(e.exerciseId) ?? { sessions: new Set<string>(), sets: 0 };
      ex.sessions.add(w.id);
      ex.sets += done.length;
      stat.byExercise.set(e.exerciseId, ex);
      groups.set(group, stat);
    });
  });
  return [...groups.values()]
    .map(({ sessionIds, byExercise, ...stat }) => ({
      ...stat,
      sessions: sessionIds.size,
      exercises: [...byExercise.entries()]
        .map(([exerciseId, e]) => ({ exerciseId, sessions: e.sessions.size, sets: e.sets }))
        .sort((a, b) => b.sets - a.sets),
    }))
    .sort((a, b) => b.sets - a.sets || a.group.localeCompare(b.group));
}

/** One exercise across workouts, oldest first. Workouts where it had no ticked set are skipped. */
export function exerciseHistory(workouts: Workout[], exerciseId: string): ExercisePoint[] {
  return workouts
    .flatMap((w) => {
      const sets = w.exercises
        .filter((e) => e.exerciseId === exerciseId)
        .flatMap((e) => workoutSetNumbers(e.sets));
      if (!sets.length) return [];
      const weights = sets.map((s) => s.weightKg).filter((kg): kg is number => kg !== null);
      const e1rms = sets
        .filter((s) => s.weightKg !== null && s.weightKg > 0 && s.reps !== null && s.reps > 0)
        .map((s) => epley(s.weightKg!, s.reps!));
      return [
        {
          startedAt: w.startedAt,
          topWeight: weights.length ? Math.max(...weights) : null,
          e1rm: e1rms.length ? Math.round(Math.max(...e1rms) * 10) / 10 : null,
          volume: sets.reduce((sum, s) => (s.weightKg !== null && s.reps !== null ? sum + s.weightKg * s.reps : sum), 0),
          sets: sets.length,
          reps: sets.reduce((sum, s) => sum + (s.reps ?? 0), 0),
        },
      ];
    })
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

/** Exercise ids by how many workouts they appear in (ticked), most frequent first. */
export function exercisesByFrequency(workouts: Workout[]): string[] {
  const counts = new Map<string, number>();
  workouts.forEach((w) =>
    new Set(w.exercises.filter((e) => e.sets.some(isWorkingSet)).map((e) => e.exerciseId)).forEach((id) =>
      counts.set(id, (counts.get(id) ?? 0) + 1),
    ),
  );
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** Whole days since an ISO timestamp, by calendar date (0 = today). */
export function calendarDaysSince(iso: string, now: Date = new Date()): number {
  const then = new Date(iso);
  then.setHours(12, 0, 0, 0);
  const today = new Date(now);
  today.setHours(12, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - then.getTime()) / DAY_MS));
}

// ── Workout calendar ──────────────────────────────────────────────────────

/** Finished workouts by the local calendar day they started on. */
export function workoutsByDay(workouts: Workout[]): Map<string, Workout[]> {
  const days = new Map<string, Workout[]>();
  workouts.forEach((w) => {
    const key = toISODate(new Date(w.startedAt));
    days.set(key, [...(days.get(key) ?? []), w]);
  });
  return days;
}

/**
 * Weeks of dates (YYYY-MM-DD) for the workout strip, oldest first and ending with the current
 * week: from the first workout's week, and always at least `minWeeks` back so there's something
 * to swipe through on day one.
 */
export function workoutWeekPages(
  workouts: Workout[],
  startDay: WeekStartDay,
  today: Date = new Date(),
  minWeeks = 8,
): string[][] {
  const current = startOfWeek(today, startDay);
  const earliestWanted = addDays(current, -7 * (minWeeks - 1));
  const firstWorkout = workouts.length
    ? startOfWeek(new Date(Math.min(...workouts.map((w) => Date.parse(w.startedAt)))), startDay)
    : current;
  const from = firstWorkout < earliestWanted ? firstWorkout : earliestWanted;
  const pages: string[][] = [];
  for (let cursor = from; cursor <= current; cursor = addDays(cursor, 7)) {
    pages.push(Array.from({ length: 7 }, (_, i) => toISODate(addDays(cursor, i))));
  }
  return pages;
}

