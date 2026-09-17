import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART_COLORS, TOOLTIP_STYLE } from '../lib/constants';
import {
  buildWeightAxis,
  estimateTdee,
  fmt,
  fmtSigned,
  groupWeeksByStartMonth,
  loggingStreak,
  movingAverage,
  rowHasValues,
  rowsInLastDays,
  shortDate,
  shortDateRange,
  toISODate,
  toNum,
  weekSummary,
} from '../lib/calc';
import { LOCALES } from '../lib/i18n';
import { useT } from '../lib/i18n-context';
import type { ArchivedWeek, DayRow, Exercise, Goal, GoalProgress, WeekStartDay, Workout } from '../lib/types';

export type ProgressView = 'body' | 'training';
import { GoalCard } from './GoalCard';
import { TrainingProgress } from './TrainingProgress';
import { KpiCard } from './ui';

type Range = 30 | 90 | 'all';

const timeOf = (date: string) => new Date(`${date}T12:00:00`).getTime();
const isoOf = (time: number) => toISODate(new Date(time));

const good = 'text-emerald-600 dark:text-emerald-400';
const bad = 'text-red-600 dark:text-red-400';

/**
 * Where the cut stands: the goal, four numbers that matter, the weight trend, and the archived
 * weeks (each opens in the calendar, where it's edited).
 */
export function ProgressTab({
  goal,
  goalStats,
  dailyRows,
  history,
  onGoalChange,
  onOpenWeek,
  onDeleteWeek,
  view,
  onViewChange,
  training,
}: {
  view: ProgressView;
  onViewChange: (view: ProgressView) => void;
  /** Present when workouts are available (signed in). */
  training?: {
    status: 'idle' | 'loading' | 'ready' | 'error';
    workouts: Workout[];
    exercises: Exercise[];
    weekStartDay: WeekStartDay;
  };
  goal: Goal;
  goalStats: GoalProgress;
  /** Every tracked day, archived and live, oldest first. */
  dailyRows: DayRow[];
  history: ArchivedWeek[];
  onGoalChange: (goal: Goal) => void;
  onOpenWeek: (date: string) => void;
  onDeleteWeek: (id: string) => void;
}) {
  const { t } = useT();
  const shown = training ? view : 'body';
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      {training && (
        <div className="track grid grid-cols-2 rounded-2xl p-1" role="tablist" aria-label={t('nav.progress')}>
          {(['body', 'training'] as ProgressView[]).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={shown === v}
              onClick={() => onViewChange(v)}
              className={`rounded-xl py-2 text-sm font-semibold transition-all duration-300 ease-sheet ${
                shown === v ? 'thumb text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {t(v === 'body' ? 'progress.body' : 'progress.training')}
            </button>
          ))}
        </div>
      )}

      {shown === 'body' ? (
        <div key="body" className="animate-fade-up space-y-5">
          <GoalCard goal={goal} progress={goalStats} onChange={onGoalChange} />
          <KeyNumbers dailyRows={dailyRows} ratePerWeek={goalStats.ratePerWeek} />
          <WeightChart dailyRows={dailyRows} />
          <History history={history} onOpenWeek={onOpenWeek} onDeleteWeek={onDeleteWeek} />
        </div>
      ) : (
        <div key="training" className="animate-fade-up">
          <TrainingProgress {...training!} />
        </div>
      )}
    </div>
  );
}

function KeyNumbers({ dailyRows, ratePerWeek }: { dailyRows: DayRow[]; ratePerWeek: number | null }) {
  const { t } = useT();
  const stats = useMemo(() => {
    const recent = weekSummary(rowsInLastDays(dailyRows, 28));
    return { deficit: recent.deficit, tdee: estimateTdee(dailyRows), streak: loggingStreak(dailyRows) };
  }, [dailyRows]);

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <KpiCard
        label={t('progress.rate')}
        value={fmtSigned(ratePerWeek, 2)}
        unit={t('goal.perWeek')}
        color={ratePerWeek === null ? undefined : ratePerWeek <= 0 ? good : bad}
        hint={ratePerWeek === null ? t('goal.needsWeighIns') : t('progress.last4Weeks')}
      />
      <KpiCard
        label={t('progress.avgDeficit')}
        value={fmt(stats.deficit)}
        unit="kcal"
        color={stats.deficit === null ? undefined : stats.deficit >= 0 ? good : bad}
        hint={t('progress.last4Weeks')}
      />
      <KpiCard
        label={t('progress.maintenance')}
        value={fmt(stats.tdee.tdee)}
        unit="kcal"
        hint={stats.tdee.tdee === null ? t('progress.needsData') : t('progress.maintenanceHint')}
      />
      <KpiCard
        label={t('progress.streak')}
        value={String(stats.streak)}
        unit={stats.streak === 1 ? t('progress.day') : t('progress.days')}
      />
    </div>
  );
}

function WeightChart({ dailyRows }: { dailyRows: DayRow[] }) {
  const { t, language } = useT();
  const locale = LOCALES[language];
  const [range, setRange] = useState<Range>(90);

  const points = useMemo(() => {
    // The trend is computed over everything, then cut to the range, so its first points still
    // average the days before the window.
    const weights = dailyRows.map((d) => toNum(d.weight));
    const trend = movingAverage(weights, 7);
    // A real time axis, so untracked days still take up space.
    const all = dailyRows.map((d, i) => ({ date: d.date, time: timeOf(d.date), weight: weights[i], trend: trend[i] }));
    const visibleDates = new Set(
      range === 'all' ? all.map((p) => p.date) : rowsInLastDays(dailyRows, range).map((d) => d.date),
    );
    return all.filter((p) => p.date && visibleDates.has(p.date) && (p.weight !== null || p.trend !== null));
  }, [dailyRows, range]);

  const axis = useMemo(
    () =>
      buildWeightAxis(
        points.flatMap((p) => [p.weight, p.trend]).filter((v): v is number => v !== null),
      ),
    [points],
  );

  const latestTrend = [...points].reverse().find((p) => p.trend !== null)?.trend ?? null;
  const hasWeighIns = points.some((p) => p.weight !== null);

  const ranges: Array<{ value: Range; label: string }> = [
    { value: 30, label: t('progress.range1m') },
    { value: 90, label: t('progress.range3m') },
    { value: 'all', label: t('progress.rangeAll') },
  ];

  return (
    <section className="surface p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{t('kpi.weight')}</h2>
          <p className="mt-0.5 text-2xl font-bold tabular-nums">
            {fmt(latestTrend, 1)}
            <span className="ml-1 text-sm font-normal text-zinc-500">kg</span>
          </p>
        </div>
        <div className="track flex rounded-full p-0.5" role="group" aria-label={t('kpi.weight')}>
          {ranges.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setRange(r.value)}
              aria-pressed={range === r.value}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                range === r.value ? 'thumb text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {hasWeighIns ? (
        <>
          <div className="mb-2 flex gap-4 text-xs text-zinc-500">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: CHART_COLORS.weighIn }} />
              {t('progress.weighIns')}
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="h-0.5 w-4 rounded-full" style={{ backgroundColor: CHART_COLORS.trend }} />
              {t('progress.trend')}
            </span>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis
                dataKey="time"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(time: number) => shortDate(isoOf(time), locale)}
                stroke={CHART_COLORS.axis}
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={32}
              />
              <YAxis
                domain={axis.domain}
                ticks={axis.ticks}
                stroke={CHART_COLORS.axis}
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={36}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                cursor={{ stroke: CHART_COLORS.axis, strokeDasharray: '3 3' }}
                labelFormatter={(time) => shortDate(isoOf(Number(time)), locale)}
                formatter={(value) => `${Number(value).toFixed(1)} kg`}
              />
              {/* Weigh-ins are occasional, so they're dots; joining them would imply daily data. */}
              <Line
                dataKey="weight"
                name={t('progress.weighIns')}
                stroke="transparent"
                dot={{ r: 4, fill: CHART_COLORS.weighIn, stroke: 'var(--tooltip-bg)', strokeWidth: 2 }}
                activeDot={{ r: 6, fill: CHART_COLORS.weighIn, stroke: 'var(--tooltip-bg)', strokeWidth: 2 }}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="trend"
                name={t('progress.trend')}
                stroke={CHART_COLORS.trend}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: CHART_COLORS.trend, stroke: 'var(--tooltip-bg)', strokeWidth: 2 }}
                connectNulls
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-zinc-300 px-4 py-10 text-center dark:border-zinc-700">
          <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">{t('progress.noWeighIns')}</p>
          <p className="mt-1 text-xs text-zinc-500">{t('progress.noWeighInsHint')}</p>
        </div>
      )}
    </section>
  );
}

function History({
  history,
  onOpenWeek,
  onDeleteWeek,
}: {
  history: ArchivedWeek[];
  onOpenWeek: (date: string) => void;
  onDeleteWeek: (id: string) => void;
}) {
  const { t, language } = useT();
  const locale = LOCALES[language];
  const months = useMemo(() => groupWeeksByStartMonth(history, locale), [history, locale]);
  // The latest month starts open; the rest stay folded so a long history doesn't bury the page.
  const [open, setOpen] = useState<Set<string>>(() => new Set(months[0] ? [months[0].key] : []));

  function toggle(key: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-sm font-semibold">{t('progress.history')}</h2>
        {history.length > 0 && (
          <p className="text-xs text-zinc-500">{t('progress.historyCount', { count: history.length })}</p>
        )}
      </div>

      {months.length === 0 && (
        <p className="surface px-5 py-8 text-center text-sm text-zinc-500">{t('progress.historyEmpty')}</p>
      )}

      {months.map((month) => {
        const isOpen = open.has(month.key);
        const summary = weekSummary(month.weeks.flatMap((w) => w.days));
        return (
          <div key={month.key} className="surface overflow-hidden">
            <button
              type="button"
              onClick={() => toggle(month.key)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-zinc-900/[0.03] dark:hover:bg-white/[0.03]"
            >
              <span className="text-sm font-semibold first-letter:uppercase">{month.label}</span>
              <span className="flex items-center gap-4">
                <DeficitValue value={summary.deficit} />
                <Chevron open={isOpen} />
              </span>
            </button>

            {isOpen && (
              <ul className="animate-fade-in border-t border-zinc-200/70 dark:border-white/5">
                {month.weeks.map((week) => (
                  <WeekRow
                    key={week.id}
                    week={week}
                    locale={locale}
                    onOpen={() => onOpenWeek(week.weekStart)}
                    onDelete={() => onDeleteWeek(week.id)}
                  />
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}

function WeekRow({
  week,
  locale,
  onOpen,
  onDelete,
}: {
  week: ArchivedWeek;
  locale: string;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const { t } = useT();
  const logged = week.days.filter(rowHasValues).length;
  return (
    <li className="group flex items-center border-b border-zinc-200/70 last:border-b-0 dark:border-white/5">
      <button
        type="button"
        onClick={onOpen}
        title={t('progress.openWeek')}
        className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3 pl-5 pr-2 text-left transition-colors hover:bg-zinc-900/[0.03] dark:hover:bg-white/[0.03]"
      >
        <span className="min-w-0">
          <span className="block text-sm font-medium tabular-nums">
            {shortDateRange(week.weekStart, week.weekEnd, locale)}
          </span>
          <span className="block text-xs text-zinc-500">{t('week.daysLogged', { count: logged })}</span>
        </span>
        <span className="flex shrink-0 items-center gap-4 text-right">
          <span className="hidden text-sm tabular-nums text-zinc-600 dark:text-zinc-400 sm:inline">
            {fmt(week.avgWeight, 1)} <span className="text-xs text-zinc-500">kg</span>
          </span>
          <DeficitValue value={week.avgDeficit} />
        </span>
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={t('archive.deleteWeek')}
        title={t('archive.deleteWeek')}
        className="mr-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400 sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
        </svg>
      </button>
    </li>
  );
}

function DeficitValue({ value }: { value: number | null }) {
  return (
    <span className={`text-sm font-semibold tabular-nums ${value === null ? 'text-zinc-400' : value >= 0 ? good : bad}`}>
      {fmt(value)} <span className="text-xs font-normal text-zinc-500">kcal</span>
    </span>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`h-4 w-4 text-zinc-400 transition-transform duration-300 ease-sheet ${open ? 'rotate-180' : ''}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}
