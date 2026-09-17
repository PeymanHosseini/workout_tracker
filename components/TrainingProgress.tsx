import { useEffect, useMemo, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  calendarDaysSince,
  exerciseHistory,
  exercisesByFrequency,
  muscleGroupStats,
  shortDate,
  toISODate,
  trainingTotals,
  weeklyTraining,
  weeksCovered,
  workoutsInLastDays,
} from '../lib/calc';
import { CHART_COLORS, MUSCLE_GROUPS, TOOLTIP_STYLE, type MuscleGroup } from '../lib/constants';
import { LOCALES } from '../lib/i18n';
import { useT } from '../lib/i18n-context';
import type { Exercise, ExercisePoint, MuscleStat, WeekStartDay, Workout } from '../lib/types';
import { Dropdown } from './Dropdown';
import { KpiCard } from './ui';

type Range = 28 | 84 | 365 | null;
type Metric = 'e1rm' | 'topWeight' | 'volume';

/** One hue for every training chart: each shows a single measure, so colour carries no identity. */
const INK = CHART_COLORS.trend;

const kg = (value: number, locale: string) =>
  value >= 10_000 ? `${(value / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} t` : `${Math.round(value).toLocaleString(locale)} kg`;

/**
 * Training progress: how much and how often, by muscle group, and how each lift is moving.
 * All numbers come from finished workouts (ticked sets only).
 */
export function TrainingProgress({
  status,
  workouts,
  exercises,
  weekStartDay,
}: {
  status: 'idle' | 'loading' | 'ready' | 'error';
  workouts: Workout[];
  exercises: Exercise[];
  weekStartDay: WeekStartDay;
}) {
  const { t, language } = useT();
  const locale = LOCALES[language];
  const [range, setRange] = useState<Range>(84);
  const [focusExercise, setFocusExercise] = useState<string | null>(null);
  const exerciseRef = useRef<HTMLElement | null>(null);

  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const inRange = useMemo(() => workoutsInLastDays(workouts, range), [workouts, range]);
  const totals = useMemo(() => trainingTotals(inRange), [inRange]);
  const weeks = weeksCovered(inRange, range);
  const muscles = useMemo(() => muscleGroupStats(inRange, byId), [inRange, byId]);

  if (status === 'idle' || status === 'loading') {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="surface h-24 animate-pulse" />
          ))}
        </div>
        <div className="surface h-64 animate-pulse" />
      </div>
    );
  }

  if (status === 'error') {
    return <p className="surface px-5 py-8 text-center text-sm text-zinc-500">{t('history.loadFailed')}</p>;
  }

  if (!workouts.length) {
    return (
      <div className="surface px-5 py-10 text-center">
        <p className="font-semibold text-zinc-700 dark:text-zinc-300">{t('training.empty')}</p>
        <p className="mt-1 text-sm text-zinc-500">{t('training.emptyHint')}</p>
      </div>
    );
  }

  const ranges: Array<{ value: Range; label: string }> = [
    { value: 28, label: t('training.range4w') },
    { value: 84, label: t('training.range12w') },
    { value: 365, label: t('training.range1y') },
    { value: null, label: t('progress.rangeAll') },
  ];

  function openExercise(id: string) {
    setFocusExercise(id);
    requestAnimationFrame(() => exerciseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Segmented value={range} options={ranges} onChange={setRange} label={t('training.range')} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard
          label={t('training.workouts')}
          value={String(totals.workouts)}
          hint={t('training.perWeek', { n: (totals.workouts / weeks).toLocaleString(locale, { maximumFractionDigits: 1 }) })}
        />
        <KpiCard
          label={t('log.setsDone')}
          value={String(totals.sets)}
          hint={t('training.perWeek', { n: Math.round(totals.sets / weeks) })}
        />
        <KpiCard label={t('training.volume')} value={totals.volume ? kg(totals.volume, locale) : '—'} hint={t('training.volumeHint')} />
        <KpiCard label={t('training.time')} {...timeTrained(totals.durationMs)} />
      </div>

      <WeeklyChart workouts={inRange} range={range} weekStartDay={weekStartDay} locale={locale} />

      <MuscleGroups stats={muscles} weeks={weeks} exercises={byId} onOpenExercise={openExercise} />

      <section ref={exerciseRef} className="scroll-mt-20">
        <ExerciseProgress
          workouts={workouts}
          inRange={inRange}
          exercises={byId}
          selected={focusExercise}
          onSelect={setFocusExercise}
          locale={locale}
        />
      </section>
    </div>
  );
}

/** "14:05 h" or "45 min" — seconds are noise at this scale. */
function timeTrained(ms: number): { value: string; unit: string } {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return { value: String(minutes), unit: 'min' };
  return { value: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`, unit: 'h' };
}

function Segmented<T extends string | number | null>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="track flex rounded-full p-0.5" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
            value === o.value ? 'thumb text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function WeeklyChart({
  workouts,
  range,
  weekStartDay,
  locale,
}: {
  workouts: Workout[];
  range: Range;
  weekStartDay: WeekStartDay;
  locale: string;
}) {
  const { t } = useT();
  const data = useMemo(() => {
    const since = range === null ? null : new Date(Date.now() - range * 86_400_000);
    return weeklyTraining(workouts, weekStartDay, since);
  }, [workouts, range, weekStartDay]);
  const thisWeek = data[data.length - 1];

  return (
    <section className="surface p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{t('training.weeklyVolume')}</h2>
          <p className="mt-0.5 text-xs text-zinc-500">{t('training.weeklyVolumeHint')}</p>
        </div>
        {thisWeek && (
          <div className="text-right">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">{t('history.thisWeek')}</p>
            <p className="text-lg font-bold tabular-nums">{thisWeek.volume ? kg(thisWeek.volume, locale) : '—'}</p>
          </div>
        )}
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap={data.length > 20 ? 1 : 6}>
          <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
          <XAxis
            dataKey="start"
            tickFormatter={(d: string) => shortDate(d, locale)}
            stroke={CHART_COLORS.axis}
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={24}
          />
          <YAxis
            stroke={CHART_COLORS.axis}
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={40}
            tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}t` : String(v))}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            cursor={{ fill: 'var(--chart-grid)', opacity: 0.5 }}
            labelFormatter={(d) => t('training.weekOf', { date: shortDate(String(d), locale) })}
            formatter={(value, _name, item) => {
              const week = item.payload as (typeof data)[number];
              return [
                `${kg(Number(value), locale)} · ${t('history.workoutCount', { count: week.workouts })} · ${t('log.setCount', { count: week.sets })}`,
                t('training.volume'),
              ];
            }}
          />
          <Bar dataKey="volume" fill={INK} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </section>
  );
}

function MuscleGroups({
  stats,
  weeks,
  exercises,
  onOpenExercise,
}: {
  stats: MuscleStat[];
  weeks: number;
  exercises: Map<string, Exercise>;
  onOpenExercise: (id: string) => void;
}) {
  const { t, language } = useT();
  const locale = LOCALES[language];
  const [open, setOpen] = useState<string | null>(null);
  const maxSets = Math.max(1, ...stats.map((s) => s.sets));
  // Groups never trained in the range are listed too (dimmed), so a skipped muscle stands out.
  const untrained = MUSCLE_GROUPS.filter((g) => g !== 'other' && g !== 'cardio' && !stats.some((s) => s.group === g));

  const lastLabel = (iso: string) => {
    const days = calendarDaysSince(iso);
    return days === 0 ? t('training.today') : t('training.daysAgo', { count: days });
  };

  return (
    <section className="surface overflow-hidden">
      <div className="px-5 pb-2 pt-5">
        <h2 className="text-sm font-semibold">{t('training.muscles')}</h2>
        <p className="mt-0.5 text-xs text-zinc-500">{t('training.musclesHint')}</p>
      </div>

      <ul>
        {stats.map((stat) => {
          const isOpen = open === stat.group;
          const perWeek = (stat.sessions / weeks).toLocaleString(locale, { maximumFractionDigits: 1 });
          return (
            <li key={stat.group} className="border-t border-zinc-200/70 first:border-t-0 dark:border-white/5">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : stat.group)}
                aria-expanded={isOpen}
                className="w-full px-5 py-3 text-left transition-colors hover:bg-zinc-900/[0.03] dark:hover:bg-white/[0.03]"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{t(`muscle.${stat.group as MuscleGroup}`)}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {t('log.setCount', { count: stat.sets })}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-200/70 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full transition-[width] duration-500 ease-sheet"
                    style={{ width: `${(stat.sets / maxSets) * 100}%`, backgroundColor: INK }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-zinc-500">
                  <span>
                    {t('training.timesPerWeek', { n: perWeek })} · {t('training.last', { when: lastLabel(stat.lastTrained) })}
                  </span>
                  {stat.volume > 0 && <span className="tabular-nums">{kg(stat.volume, locale)}</span>}
                </div>
              </button>

              {isOpen && (
                <ul className="animate-fade-in space-y-0.5 px-3 pb-3">
                  {stat.exercises.map((e) => (
                    <li key={e.exerciseId}>
                      <button
                        type="button"
                        onClick={() => onOpenExercise(e.exerciseId)}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-zinc-900/[0.04] dark:hover:bg-white/[0.05]"
                      >
                        <span className="truncate text-blue-600 dark:text-blue-400">
                          {exercises.get(e.exerciseId)?.name ?? t('routine.missingExercise')}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-zinc-500">
                          {t('history.workoutCount', { count: e.sessions })} · {t('log.setCount', { count: e.sets })}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      {untrained.length > 0 && (
        <div className="border-t border-zinc-200/70 px-5 py-3 dark:border-white/5">
          <p className="text-xs text-zinc-500">
            <span className="font-medium">{t('training.notTrained')}</span>{' '}
            {untrained.map((g) => t(`muscle.${g}`)).join(', ')}
          </p>
        </div>
      )}
    </section>
  );
}

function ExerciseProgress({
  workouts,
  inRange,
  exercises,
  selected,
  onSelect,
  locale,
}: {
  workouts: Workout[];
  inRange: Workout[];
  exercises: Map<string, Exercise>;
  selected: string | null;
  onSelect: (id: string) => void;
  locale: string;
}) {
  const { t } = useT();
  const [metric, setMetric] = useState<Metric>('e1rm');
  const options = useMemo(() => {
    // Exercises done in the range first; everything else trained before follows.
    const ids = [...new Set([...exercisesByFrequency(inRange), ...exercisesByFrequency(workouts)])];
    return ids.map((id) => ({ value: id, label: exercises.get(id)?.name ?? t('routine.missingExercise') }));
  }, [inRange, workouts, exercises, t]);
  const current = selected ?? options[0]?.value ?? null;

  useEffect(() => {
    if (!selected && options[0]) onSelect(options[0].value);
  }, [selected, options, onSelect]);

  const all = useMemo(() => (current ? exerciseHistory(workouts, current) : []), [workouts, current]);
  const inRangeIds = useMemo(() => new Set(inRange.map((w) => w.startedAt)), [inRange]);
  const points = all.filter((p) => inRangeIds.has(p.startedAt));
  const bodyweight = all.length > 0 && all.every((p) => p.topWeight === null);
  const activeMetric: Metric | 'reps' = bodyweight ? 'reps' : metric;
  const valueOf = (p: ExercisePoint) => (activeMetric === 'reps' ? p.reps : p[activeMetric]);

  const best = all.reduce<number | null>((max, p) => {
    const v = valueOf(p);
    return v !== null && (max === null || v > max) ? v : max;
  }, null);
  const first = points.find((p) => valueOf(p) !== null);
  const last = [...points].reverse().find((p) => valueOf(p) !== null);
  const change = first && last && first !== last ? valueOf(last)! - valueOf(first)! : null;
  const unit = activeMetric === 'reps' ? t('log.reps').toLowerCase() : 'kg';
  const format = (v: number) =>
    activeMetric === 'volume' ? kg(v, locale) : `${v.toLocaleString(locale, { maximumFractionDigits: 1 })} ${unit}`;

  const metrics: Array<{ value: Metric; label: string }> = [
    { value: 'e1rm', label: t('training.e1rm') },
    { value: 'topWeight', label: t('training.topWeight') },
    { value: 'volume', label: t('training.volume') },
  ];

  if (!options.length || !current) return null;

  const data = points.map((p) => ({ ...p, time: Date.parse(p.startedAt), value: valueOf(p) }));

  return (
    <div className="surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{t('training.exerciseProgress')}</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            {bodyweight ? t('training.repsHint') : metric === 'e1rm' ? t('training.e1rmHint') : t('training.metricHint')}
          </p>
        </div>
        <Dropdown label={t('training.exercise')} value={current} options={options} onChange={onSelect} />
      </div>

      {!bodyweight && (
        <div className="mt-4">
          <Segmented value={metric} options={metrics} onChange={setMetric} label={t('training.exerciseProgress')} />
        </div>
      )}

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Figure label={t('training.latest')} value={last ? format(valueOf(last)!) : '—'} />
        <Figure
          label={t('training.change')}
          value={change === null ? '—' : `${change > 0 ? '+' : ''}${format(change)}`}
          tone={change === null || change === 0 ? undefined : change > 0 ? 'up' : 'down'}
        />
        <Figure label={t('training.best')} value={best === null ? '—' : format(best)} />
      </div>

      {data.length >= 2 ? (
        <div className="mt-4">
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis
                dataKey="time"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(time: number) => shortDate(toISODate(new Date(time)), locale)}
                stroke={CHART_COLORS.axis}
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={32}
              />
              <YAxis
                domain={['auto', 'auto']}
                stroke={CHART_COLORS.axis}
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={40}
                tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}t` : String(Math.round(v)))}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                cursor={{ stroke: CHART_COLORS.axis, strokeDasharray: '3 3' }}
                labelFormatter={(time) => shortDate(toISODate(new Date(Number(time))), locale)}
                formatter={(value, _name, item) => {
                  const p = item.payload as ExercisePoint;
                  return [`${format(Number(value))} · ${t('log.setCount', { count: p.sets })}`, metrics.find((m) => m.value === metric)?.label ?? ''];
                }}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke={INK}
                strokeWidth={2}
                dot={{ r: 4, fill: INK, stroke: 'var(--tooltip-bg)', strokeWidth: 2 }}
                activeDot={{ r: 6, fill: INK, stroke: 'var(--tooltip-bg)', strokeWidth: 2 }}
                connectNulls
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
          {t('training.needTwo')}
        </p>
      )}
    </div>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
  const color =
    tone === 'up' ? 'text-emerald-600 dark:text-emerald-400' : tone === 'down' ? 'text-red-600 dark:text-red-400' : '';
  return (
    <div className="track rounded-xl px-3 py-2">
      <p className="truncate text-[11px] font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`truncate text-base font-bold tabular-nums ${color}`}>{value}</p>
    </div>
  );
}
