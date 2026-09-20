import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHART_COLORS, FIELD_RULES, NUMERIC_FIELDS, type NumberRule } from '../lib/constants';
import { NumberInput } from './NumberInput';
import {
  dayFill,
  fmt,
  fmtDate,
  missingFields,
  rowHasValues,
  todayISO,
  toNum,
  weekMonthLabel,
  weekSummary,
  withinRule,
} from '../lib/calc';
import type { CalendarDay, DayPatch, DayRow } from '../lib/types';
import { useT } from '../lib/i18n-context';
import { LOCALES, type Translate } from '../lib/i18n';

const inputClass =
  'w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 text-xs text-zinc-900 dark:text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30';

/** The box is the label; the input inside it is borderless, so a long label can wrap above it. */
const fieldBoxClass =
  'field flex h-full cursor-text flex-col justify-between rounded-xl border px-3 pb-2 pt-2 transition focus-within:border-blue-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:focus-within:bg-zinc-950';
const fieldInputClass =
  'mt-1 w-full bg-transparent p-0 text-lg font-semibold tabular-nums text-zinc-900 outline-none dark:text-zinc-100';

const card = 'surface';

const iconButton =
  'flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-900/5 hover:text-zinc-900 active:scale-90 disabled:pointer-events-none disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-zinc-100';

type EntryField = (typeof NUMERIC_FIELDS)[number] | 'weight';

const CALORIE_FIELDS = NUMERIC_FIELDS.filter((f) => f === 'burn' || f === 'eat');
const MACRO_FIELDS = NUMERIC_FIELDS.filter((f) => f !== 'burn' && f !== 'eat');

const fieldLabel = (t: Translate, field: EntryField) => t(`field.${field}`);

/** Same colour as the field's chart series, so the two read as one thing. */
const FIELD_COLORS: Record<EntryField, string> = {
  burn: CHART_COLORS.burn,
  eat: CHART_COLORS.eat,
  carb: CHART_COLORS.carb,
  fat: CHART_COLORS.fat,
  protein: CHART_COLORS.protein,
  weight: CHART_COLORS.weight,
};

function Dot({ color }: { color: string }) {
  return <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={direction === 'left' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
    </svg>
  );
}

const tableHeaders = (t: Translate) => [
  t('field.day'),
  t('field.date'),
  ...NUMERIC_FIELDS.map((f) => fieldLabel(t, f)),
  t('field.deficit'),
  t('field.weight'),
];

function deficitOf(row: DayRow): number | null {
  const burn = toNum(row.burn);
  const eat = toNum(row.eat);
  return burn !== null && eat !== null ? burn - eat : null;
}

/**
 * Label sits inside the box, above the number — reads well at a glance on a phone. It wraps
 * (hyphenated in the UI language) rather than overflowing: "Kohlenhydrate g" or
 * "Carbohidratos g" don't fit a third of a phone's width on one line.
 */
function Field({
  label,
  color,
  value,
  rule,
  onChange,
}: {
  label: string;
  color: string;
  value: string;
  rule: NumberRule;
  onChange: (value: string) => void;
}) {
  const { language } = useT();
  const invalid = !withinRule(value, rule);
  return (
    <label className={`${fieldBoxClass} ${invalid ? '!border-rose-400 !ring-rose-400/20 dark:!border-rose-500/70' : ''}`}>
      <span className="flex items-start gap-1.5 text-[11px] font-medium uppercase leading-tight tracking-wide text-zinc-500">
        <span className="mt-[0.3rem] flex">
          <Dot color={color} />
        </span>
        <span lang={language} className="min-w-0 break-words [hyphens:auto]">
          {label}
        </span>
      </span>
      <NumberInput rule={rule} value={value} onValueChange={onChange} placeholder="—" className={fieldInputClass} />
    </label>
  );
}

/** Inputs for one day: calories, then macros, then an optional weigh-in. */
function DayEditor({ row, onChange }: { row: DayRow; onChange: (field: EntryField, value: string) => void }) {
  const { t, language } = useT();
  // Weigh-ins are occasional, so the field stays out of the way until asked for.
  const [showWeight, setShowWeight] = useState(row.weight !== '');

  const field = (name: EntryField) => (
    <Field
      key={name}
      label={fieldLabel(t, name)}
      color={FIELD_COLORS[name]}
      value={row[name]}
      rule={FIELD_RULES[name]}
      onChange={(value) => onChange(name, value)}
    />
  );

  // Named, not just counted: "Carbs and Fat" is easier to act on than "2 left".
  const missing = missingFields(row);
  const started = missing.length < NUMERIC_FIELDS.length;

  return (
    <div className="space-y-4">
      {started && missing.length > 0 && (
        <p className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400">
          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full border border-amber-500" />
          {t('week.stillEmpty', {
            fields: new Intl.ListFormat(LOCALES[language], { style: 'long', type: 'conjunction' }).format(
              missing.map((field) => t(`fieldShort.${field}`)),
            ),
          })}
        </p>
      )}

      <div>
        <p className="mb-2 text-xs font-medium text-zinc-500">{t('week.calories')}</p>
        <div className="grid grid-cols-2 gap-3">{CALORIE_FIELDS.map(field)}</div>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-zinc-500">{t('week.macros')}</p>
        <div className="grid grid-cols-3 gap-3">{MACRO_FIELDS.map(field)}</div>
      </div>

      {showWeight ? (
        <div className="grid grid-cols-2 items-end gap-3">
          {field('weight')}
          {row.weight === '' && (
            <button
              type="button"
              onClick={() => setShowWeight(false)}
              className="justify-self-start pb-3 text-xs text-zinc-500 transition-colors hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              {t('week.cancel')}
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowWeight(true)}
          className="w-full rounded-xl border border-dashed border-zinc-300 py-2.5 text-sm text-zinc-500 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-zinc-700 dark:hover:border-blue-500/60 dark:hover:text-blue-400"
        >
          {t('week.addWeighIn')}
        </button>
      )}
    </div>
  );
}

export function WeekTab({
  week,
  calendar,
  defColor,
  banner,
  onUpdateRow,
  onUpdateArchivedDay,
  onArchiveWeek,
  focusDate,
}: {
  /** The live week. */
  week: DayRow[];
  /** Consecutive 7-day pages ending with the live week (see buildCalendarWeeks). */
  calendar: CalendarDay[][];
  defColor: (v: number | null) => string;
  banner?: React.ReactNode;
  onUpdateRow: (index: number, field: keyof DayRow, value: string) => void;
  onUpdateArchivedDay: (weekId: string, index: number, patch: DayPatch) => void;
  onArchiveWeek: () => void;
  /** Open on the week holding this date (e.g. picked from History) instead of today. */
  focusDate?: string;
}) {
  const { t, language } = useT();
  // This screen only renders after the data has loaded — never on the server — so reading the
  // local clock up front is safe, and the first paint already lands on today.
  const [today] = useState(() => todayISO());
  const lastPage = calendar.length - 1;
  // Where to open: the focused date's week and day, else today on the current week.
  const [initial] = useState(() => {
    const target = focusDate ?? today;
    const found = calendar.findIndex((days) => days.some((d) => d.date === target));
    const startPage = found >= 0 ? found : lastPage;
    const index = calendar[startPage]?.findIndex((d) => d.date === target) ?? -1;
    return { page: startPage, selected: index >= 0 ? index : 0 };
  });
  const [page, setPage] = useState(initial.page);
  const [selected, setSelected] = useState(initial.selected);
  const [showTable, setShowTable] = useState(false);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const isLive = page === lastPage;
  const days = calendar[page] ?? [];

  // Open on the starting week, without an animated scroll.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollLeft = initial.page * el.clientWidth;
  }, [initial.page]);

  // When a week is archived a page is added; if you were on the current week, stay on it.
  const pageCount = useRef(calendar.length);
  useLayoutEffect(() => {
    const previous = pageCount.current;
    pageCount.current = calendar.length;
    if (calendar.length === previous) return;
    if (page === previous - 1) {
      const el = scrollerRef.current;
      if (el) el.scrollLeft = el.scrollWidth;
      setPage(calendar.length - 1);
      const index = calendar[calendar.length - 1]?.findIndex((d) => d.date === today) ?? -1;
      setSelected(index >= 0 ? index : 0);
    }
  }, [calendar, page, today]);

  /*
   * A reflow can leave a scroll-snap container on another page (a rotated phone, a resized
   * window, a mobile toolbar sliding away), so put the current week back under the viewport.
   */
  const pageRef = useRef(page);
  pageRef.current = page;
  useEffect(() => {
    const reanchor = () => {
      const el = scrollerRef.current;
      if (el?.clientWidth) el.scrollLeft = pageRef.current * el.clientWidth;
    };
    window.addEventListener('resize', reanchor);
    window.visualViewport?.addEventListener('resize', reanchor);
    return () => {
      window.removeEventListener('resize', reanchor);
      window.visualViewport?.removeEventListener('resize', reanchor);
    };
  }, []);

  // Track which page is in view as you swipe.
  const frame = useRef(0);
  function onScroll() {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = scrollerRef.current;
      if (!el || !el.clientWidth) return;
      const next = Math.round(el.scrollLeft / el.clientWidth);
      if (next !== page) {
        setPage(Math.max(0, Math.min(lastPage, next)));
        if (next !== lastPage) setShowTable(false);
      }
    });
  }

  function goTo(target: number) {
    const el = scrollerRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(lastPage, target));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    if (clamped === lastPage) {
      const index = calendar[lastPage].findIndex((d) => d.date === today);
      if (index >= 0) setSelected(index);
    }
  }

  // Let the highlight settle before it starts animating, so it doesn't glide in on load.
  const [thumbReady, setThumbReady] = useState(false);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setThumbReady(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);

  const heading =
    weekMonthLabel(
      days.map((d) => d.date),
      LOCALES[language],
    ) || t('week.thisWeek');

  const current = days[selected];
  const row = current?.row ?? null;
  const deficit = row ? deficitOf(row) : null;

  function edit(field: EntryField, value: string) {
    const source = current?.source;
    if (!source) return;
    if (source.kind === 'live') onUpdateRow(source.index, field, value);
    else onUpdateArchivedDay(source.weekId, source.index, { [field]: value });
  }

  // The summary follows whichever week is on screen.
  const pageRows = days.map((d) => d.row).filter((r): r is DayRow => r !== null);
  const summary = weekSummary(pageRows);
  const loggedDays = pageRows.filter(rowHasValues).length;

  const stats = [
    { label: t('kpi.avgDeficit'), value: fmt(summary.deficit), unit: 'kcal', color: defColor(summary.deficit), dot: CHART_COLORS.deficit, lead: true },
    { label: t('kpi.avgEat'), value: fmt(summary.eat), unit: 'kcal', dot: CHART_COLORS.eat },
    { label: t('kpi.avgBurn'), value: fmt(summary.burn), unit: 'kcal', dot: CHART_COLORS.burn },
    { label: t('kpi.avgWeight'), value: fmt(summary.weight, 1), unit: 'kg', dot: CHART_COLORS.weightAvg },
  ];

  const todayIndexOnLive = calendar[lastPage]?.findIndex((d) => d.date === today) ?? -1;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      {banner}

      {/* The calendar: month + navigation + the week's action, then swipeable weeks */}
      <div className={`${card} p-2`}>
        {/* Month on the left; arrows pinned to the right edge so neither the month's length nor the
            button's label (Archive Week / Today) can move them. */}
        <div className="flex items-center gap-2 pb-2 pl-2 pr-1 pt-1">
          <h1
            // Keyed by the week, not by the text: re-keying on a language change would replay
            // the animation for no reason.
            key={days[0]?.date ?? page}
            className="animate-fade-up min-w-0 flex-1 truncate text-base font-semibold tracking-tight first-letter:uppercase"
          >
            {heading}
          </h1>

          {isLive ? (
            <button
              type="button"
              onClick={onArchiveWeek}
              title={t('action.archiveWeekHint')}
              className="shrink-0 rounded-full bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-700 active:scale-[0.97] dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              {/* Short on phones, so the month and year keep their room. */}
              <span className="sm:hidden">{t('action.archiveWeekShort')}</span>
              <span className="hidden sm:inline">{t('action.archiveWeek')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goTo(lastPage)}
              className="shrink-0 rounded-full border border-zinc-300 px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-900/5 active:scale-[0.97] dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              {t('week.today')}
            </button>
          )}

          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => goTo(page - 1)}
              disabled={page === 0}
              aria-label={t('week.previous')}
              className={iconButton}
            >
              <Chevron direction="left" />
            </button>
            <button
              type="button"
              onClick={() => goTo(page + 1)}
              disabled={isLive}
              aria-label={t('week.next')}
              className={iconButton}
            >
              <Chevron direction="right" />
            </button>
          </div>
        </div>

        {/* One page per week; swipe or use the arrows. Scroll-snap gives the phone-like glide. */}
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          className="no-scrollbar -my-2 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain py-2"
        >
          {calendar.map((weekDays, p) => (
            <div key={weekDays[0]?.date || `live-${p}`} className="relative grid w-full shrink-0 snap-center grid-cols-7 gap-1">
              {/* One highlight that glides between days (7 columns, 0.25rem gaps). */}
              <span
                aria-hidden
                className={`absolute inset-y-0 left-0 rounded-xl bg-gradient-to-b from-blue-500 to-violet-500 shadow-md shadow-blue-500/25 ${
                  thumbReady ? 'transition-transform duration-500 ease-sheet' : ''
                }`}
                style={{
                  width: 'calc((100% - 1.5rem) / 7)',
                  transform: `translateX(calc(${selected} * (100% + 0.25rem)))`,
                }}
              />
              {weekDays.map((day, i) => {
                const isSelected = i === selected;
                const isToday = day.date !== '' && day.date === today;
                const tracked = day.row !== null;
                const fill = day.row ? dayFill(day.row).state : 'empty';
                const dateNumber = day.date ? Number(day.date.slice(8, 10)) : '·';
                return (
                  <button
                    key={day.date || `${day.day}-${i}`}
                    type="button"
                    tabIndex={p === page ? 0 : -1}
                    onClick={() => {
                      setSelected(i);
                      setShowTable(false);
                    }}
                    aria-pressed={p === page && isSelected}
                    aria-label={`${t(`day.${day.day}`)} ${fmtDate(day.date)}${
                      fill === 'empty' ? '' : ` · ${t(fill === 'complete' ? 'week.dayComplete' : 'week.dayPartial')}`
                    }`}
                    className={`relative z-10 flex flex-col items-center gap-1 rounded-xl py-2 transition-colors duration-300 ${
                      isSelected
                        ? 'text-white'
                        : `${tracked ? 'text-zinc-600 dark:text-zinc-400' : 'text-zinc-400 dark:text-zinc-600'} hover:bg-zinc-900/5 dark:hover:bg-white/5`
                    }`}
                  >
                    <span className={`text-[11px] font-medium uppercase transition-colors duration-300 ${isSelected ? 'text-white/80' : ''}`}>
                      {t(`day.${day.day}`).slice(0, 2)}
                    </span>
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                        isToday && !isSelected ? 'ring-2 ring-blue-500/60' : ''
                      }`}
                    >
                      {dateNumber}
                    </span>
                    {/* Solid once the day is complete; a ring while something is still blank. */}
                    <span
                      aria-hidden
                      className={`h-1.5 w-1.5 rounded-full border ${
                        fill === 'complete'
                          ? isSelected
                            ? 'border-white bg-white'
                            : 'border-emerald-500 bg-emerald-500'
                          : fill === 'partial'
                            ? isSelected
                              ? 'border-white bg-transparent'
                              : 'border-amber-500 bg-transparent'
                            : 'border-transparent bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {isLive && todayIndexOnLive < 0 && (
          <p className="px-2 pb-1 pt-2 text-xs text-zinc-500">{t('week.notInWeek', { date: fmtDate(today) })}</p>
        )}
      </div>

      {showTable && isLive ? (
        /* Spreadsheet view: the whole live week at once, dates editable. */
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full border-collapse text-sm" style={{ minWidth: 860 }}>
            <thead>
              <tr className="text-xs uppercase tracking-widest text-zinc-500">
                {tableHeaders(t).map((h) => (
                  <th key={h} className="px-3 py-3 text-left font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {week.map((r, i) => (
                <tr key={r.day} className="border-t border-zinc-200 dark:border-zinc-800">
                  <td className="whitespace-nowrap px-3 py-2 font-semibold text-zinc-700 dark:text-zinc-300">
                    {t(`day.${r.day}`)}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="date"
                      value={r.date}
                      onChange={(e) => onUpdateRow(i, 'date', e.target.value)}
                      className={inputClass}
                    />
                  </td>
                  {NUMERIC_FIELDS.map((f) => (
                    <td key={f} className="px-3 py-2">
                      <NumberInput
                        rule={FIELD_RULES[f]}
                        value={r[f]}
                        onValueChange={(value) => onUpdateRow(i, f, value)}
                        placeholder="—"
                        className={inputClass}
                      />
                    </td>
                  ))}
                  <td className={`px-3 py-2 text-xs font-semibold tabular-nums ${defColor(deficitOf(r))}`}>
                    {fmt(deficitOf(r))}
                  </td>
                  <td className="px-3 py-2">
                    <NumberInput
                      rule={FIELD_RULES.weight}
                      value={r.weight}
                      onValueChange={(value) => onUpdateRow(i, 'weight', value)}
                      placeholder="—"
                      className={inputClass}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        current && (
          /* Editor for the selected day (or a note if that day was never tracked) */
          <div key={`${page}-${selected}`} className={`${card} animate-fade-up p-5`}>
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <div className="mb-1 flex gap-1.5">
                  {current.date === today && (
                    <span className="inline-block rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                      {t('week.today')}
                    </span>
                  )}
                  {current.source?.kind === 'archived' && (
                    <span className="inline-block rounded-full bg-zinc-900/5 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                      {t('week.archivedBadge')}
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-semibold">{t(`day.${current.day}`)}</h2>
              </div>
              {row && (
                <div className="text-right">
                  <p className={`text-3xl font-bold tabular-nums tracking-tight ${defColor(deficit) || 'text-zinc-300 dark:text-zinc-700'}`}>
                    {fmt(deficit)}
                  </p>
                  <p className="text-xs text-zinc-500">{t('week.deficitKcal')}</p>
                </div>
              )}
            </div>

            {row ? (
              <DayEditor row={row} onChange={edit} />
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center dark:border-zinc-700">
                <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">{t('week.notTracked')}</p>
                <p className="mt-1 text-xs text-zinc-500">{t('week.notTrackedHint')}</p>
              </div>
            )}
          </div>
        )
      )}

      {/* The visible week at a glance */}
      <div className={`${card} p-5`}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-sm font-medium">{t('week.daysLogged', { count: loggedDays })}</p>
          {isLive && (
            <button
              type="button"
              onClick={() => setShowTable((prev) => !prev)}
              className="hidden text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:hover:text-zinc-100 sm:block"
            >
              {showTable ? t('week.dayView') : t('week.tableView')}
            </button>
          )}
        </div>
        <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-500"
            style={{ width: `${(loggedDays / 7) * 100}%` }}
          />
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Dot color={s.dot} />
                {s.label}
              </dt>
              <dd className={`mt-0.5 font-semibold tabular-nums ${s.lead ? 'text-2xl' : 'text-xl'} ${s.color ?? ''}`}>
                {s.value}
                <span className="ml-1 text-xs font-normal text-zinc-500">{s.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
