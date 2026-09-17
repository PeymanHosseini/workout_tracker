import {
  ALL_DAYS,
  DAYS_BY_JS_INDEX,
  FIELD_RULES,
  GOAL_RULES,
  DEFAULT_GOAL,
  DEFAULT_LANGUAGE,
  DEFAULT_THEME,
  KCAL_PER_KG,
  type NumberRule,
} from './constants';
import type {
  ArchivedWeek,
  Goal,
  GoalProgress,
  TdeeEstimate,
  ArchiveViewMode,
  CalendarDay,
  DayPatch,
  DaySource,
  Language,
  DayRow,
  DisplayPeriod,
  StoredData,
  ThemeMode,
  WeekStartDay,
  WeekSummary,
} from './types';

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

/** Total energy deficit across every logged day in a set of rows. */
export function totalDeficit(rows: DayRow[]): number {
  return sum(
    rows.map((r) => {
      const b = toNum(r.burn);
      const e = toNum(r.eat);
      return b !== null && e !== null ? b - e : null;
    }),
  );
}

export function expectedFatLossKg(deficitKcal: number): number {
  return deficitKcal / KCAL_PER_KG;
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
 * For each monthly period, the weekly periods with at least one day in that month (newest first).
 * A week that spans two months is listed under both.
 */
export function groupWeeksByMonth(
  weekly: DisplayPeriod[],
  monthly: DisplayPeriod[],
): Record<string, DisplayPeriod[]> {
  const out: Record<string, DisplayPeriod[]> = {};
  for (const month of monthly) {
    const key = month.periodStart.slice(0, 7);
    out[month.id] = weekly.filter((w) => w.days.some((d) => d.date.startsWith(key))).reverse();
  }
  return out;
}

export function buildMonthlyPeriods(history: ArchivedWeek[], locale = 'en-GB'): DisplayPeriod[] {
  const dayMap = new Map<string, { row: DayRow; archivedAt: string; sourceId: string }>();

  for (const week of history) {
    for (const row of week.days) {
      if (!row.date) continue;
      const current = dayMap.get(row.date);
      if (!current || week.archivedAt >= current.archivedAt) {
        dayMap.set(row.date, { row, archivedAt: week.archivedAt, sourceId: week.id });
      }
    }
  }

  const groups = new Map<string, { days: DayRow[]; sourceIds: Set<string> }>();

  for (const [date, payload] of [...dayMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const monthKey = date.slice(0, 7);
    if (!groups.has(monthKey)) groups.set(monthKey, { days: [], sourceIds: new Set() });
    const target = groups.get(monthKey)!;
    target.days.push(payload.row);
    target.sourceIds.add(payload.sourceId);
  }

  return [...groups.entries()].map(([monthKey, group]) => {
    const days = [...group.days].sort((a, b) => a.date.localeCompare(b.date));
    const summary = weekSummary(days);
    const start = days[0]?.date ?? `${monthKey}-01`;
    const end = days[days.length - 1]?.date ?? `${monthKey}-01`;

    return {
      id: `month-${monthKey}`,
      mode: 'monthly',
      label: monthLabelFromDate(start, locale),
      subLabel: `${fmtDate(start)} – ${fmtDate(end)}`,
      periodStart: start,
      periodEnd: end,
      avgBurn: summary.burn,
      avgEat: summary.eat,
      avgDeficit: summary.deficit,
      avgProtein: summary.protein,
      avgCarb: summary.carb,
      avgFat: summary.fat,
      weight: summary.weight,
      days,
      sourceIds: [...group.sourceIds],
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

export function buildWeeklyPeriods(history: ArchivedWeek[]): DisplayPeriod[] {
  return history.map((w, i) => ({
    id: w.id,
    mode: 'weekly',
    label: w.weekStart ? `${fmtDate(w.weekStart)} – ${fmtDate(w.weekEnd)}` : `Week ${i + 1}`,
    subLabel: `Start day: ${w.weekStartDay} · Archived ${new Date(w.archivedAt).toLocaleDateString()}`,
    periodStart: w.weekStart,
    periodEnd: w.weekEnd,
    avgBurn: w.avgBurn,
    avgEat: w.avgEat,
    avgDeficit: w.avgDeficit,
    avgProtein: w.avgProtein,
    avgCarb: w.avgCarb,
    avgFat: w.avgFat,
    weight: w.avgWeight,
    days: w.days,
    sourceIds: [w.id],
  }));
}

/** Days since the epoch for a YYYY-MM-DD string, anchored at noon. */
function dayNumber(date: string): number {
  return Math.round(new Date(`${date}T12:00:00`).getTime() / 86400000);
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

export function buildWeightAxis(values: number[]) {
  if (!values.length) {
    return { domain: [50, 100] as [number, number], ticks: [50, 60, 70, 80, 90, 100] };
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  let lower = Math.floor((min - 5) / 10) * 10;
  let upper = Math.ceil((max + 5) / 10) * 10;

  if (upper - lower < 20) {
    lower -= 10;
    upper += 10;
  }

  const ticks: number[] = [];
  for (let t = lower; t <= upper; t += 10) ticks.push(t);
  return { domain: [lower, upper] as [number, number], ticks };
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
