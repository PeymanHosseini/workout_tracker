import { useMemo, useState } from 'react';
import {
  completedSets,
  groupWorkoutsByWeek,
  monthGrid,
  shiftMonth,
  shortDateRange,
  todayISO,
  weeksAgo,
  workoutDuration,
  workoutsByDay,
  workoutVolume,
} from '../lib/calc';
import { LOCALES } from '../lib/i18n';
import { useT } from '../lib/i18n-context';
import type { Exercise, Workout, WeekStartDay } from '../lib/types';
import type { FinishedWorkouts } from '../lib/use-finished-workouts';
import { ExerciseThumb, useCatalog } from './ExerciseThumb';
import { Btn } from './ui';

const WEEKS_PER_PAGE = 4;

const kg = (value: number, locale: string) =>
  value >= 1000 ? `${(value / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} t` : `${Math.round(value)} kg`;

/**
 * Past workouts: a month calendar marking the days you trained (tap one to see it), then a
 * compact list by week. Rows open to show every set.
 */
export function WorkoutHistory({
  history,
  exercises,
  weekStartDay,
  onToast,
}: {
  history: FinishedWorkouts;
  exercises: Exercise[];
  weekStartDay: WeekStartDay;
  onToast: (message: string) => void;
}) {
  const { t, language } = useT();
  const locale = LOCALES[language];
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [weeksShown, setWeeksShown] = useState(WEEKS_PER_PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const byDay = useMemo(() => workoutsByDay(history.workouts), [history.workouts]);
  const weeks = useMemo(() => groupWorkoutsByWeek(history.workouts, weekStartDay), [history.workouts, weekStartDay]);
  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  async function remove(workout: Workout) {
    if (!window.confirm(t('confirm.deleteWorkout', { name: workout.name }))) return;
    try {
      await history.remove(workout.id);
      onToast(t('toast.workoutDeleted'));
    } catch {
      onToast(t('workout.saveFailed'));
    }
  }

  const weekLabel = (start: string, end: string) => {
    const ago = weeksAgo(start, weekStartDay);
    if (ago === 0) return t('history.thisWeek');
    if (ago === 1) return t('history.lastWeek');
    return shortDateRange(start, end, locale);
  };

  const row = (workout: Workout) => (
    <WorkoutRow
      key={workout.id}
      workout={workout}
      exercises={byId}
      locale={locale}
      open={open === workout.id}
      onToggle={() => setOpen((current) => (current === workout.id ? null : workout.id))}
      onDelete={() => void remove(workout)}
    />
  );

  if (history.status === 'idle' || history.status === 'loading') {
    return <div className="surface h-72 animate-pulse" aria-busy="true" />;
  }

  if (history.status === 'error') {
    return (
      <div className="surface px-5 py-6 text-center">
        <p className="text-sm text-zinc-500">{t('history.loadFailed')}</p>
        <Btn size="sm" className="mt-3" onClick={history.reload}>
          {t('workout.retry')}
        </Btn>
      </div>
    );
  }

  const selected = selectedDay ? byDay.get(selectedDay) ?? [] : null;

  return (
    <section className="space-y-3">
      <h2 className="px-1 text-sm font-semibold">{t('history.title')}</h2>

      <Calendar
        byDay={byDay}
        weekStartDay={weekStartDay}
        locale={locale}
        selected={selectedDay}
        onSelect={(day) => {
          setSelectedDay((current) => (current === day ? null : day));
          setOpen(null);
        }}
      />

      {weeks.length === 0 && (
        <p className="surface px-5 py-8 text-center text-sm text-zinc-500">{t('history.empty')}</p>
      )}

      {selected ? (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between px-1 pt-1">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
              {new Date(`${selectedDay}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}
            </h3>
            <button type="button" onClick={() => setSelectedDay(null)} className="text-xs font-medium text-blue-600 dark:text-blue-400">
              {t('history.showAll')}
            </button>
          </div>
          <ul className="surface divide-y divide-zinc-200/70 overflow-hidden dark:divide-white/5">{selected.map(row)}</ul>
        </div>
      ) : (
        <>
          {weeks.slice(0, weeksShown).map((week) => (
            <div key={week.start} className="space-y-2">
              <div className="flex items-baseline justify-between px-1 pt-1">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
                  {weekLabel(week.start, week.end)}
                </h3>
                <p className="text-xs text-zinc-500">
                  {t('history.workoutCount', { count: week.workouts.length })} ·{' '}
                  {t('log.setCount', { count: week.workouts.reduce((n, w) => n + completedSets(w).length, 0) })}
                </p>
              </div>
              <ul className="surface divide-y divide-zinc-200/70 overflow-hidden dark:divide-white/5">
                {week.workouts.map(row)}
              </ul>
            </div>
          ))}
          {weeks.length > weeksShown && (
            <Btn className="w-full justify-center" onClick={() => setWeeksShown((n) => n + WEEKS_PER_PAGE)}>
              {t('history.more')}
            </Btn>
          )}
        </>
      )}
    </section>
  );
}

function Calendar({
  byDay,
  weekStartDay,
  locale,
  selected,
  onSelect,
}: {
  byDay: Map<string, Workout[]>;
  weekStartDay: WeekStartDay;
  locale: string;
  selected: string | null;
  onSelect: (day: string) => void;
}) {
  const { t } = useT();
  const today = todayISO();
  const thisMonth = `${today.slice(0, 7)}-01`;
  const [month, setMonth] = useState(thisMonth);
  const rows = useMemo(() => monthGrid(month, weekStartDay), [month, weekStartDay]);
  const inMonth = (day: string) => day.slice(0, 7) === month.slice(0, 7);
  const count = [...byDay.entries()].filter(([day]) => inMonth(day)).reduce((n, [, list]) => n + list.length, 0);
  const title = new Date(`${month}T12:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const weekdays = rows[0].map((day) => new Date(`${day}T12:00:00`).toLocaleDateString(locale, { weekday: 'narrow' }));

  const arrow = (direction: -1 | 1) => (
    <button
      type="button"
      onClick={() => setMonth((m) => shiftMonth(m, direction))}
      disabled={direction === 1 && month >= thisMonth}
      aria-label={t(direction === -1 ? 'history.prevMonth' : 'history.nextMonth')}
      className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={direction === -1 ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
      </svg>
    </button>
  );

  return (
    <div className="surface p-4">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 pl-1">
          <p className="truncate font-semibold first-letter:uppercase">{title}</p>
          <p className="text-xs text-zinc-500">{t('history.workoutCount', { count })}</p>
        </div>
        {month !== thisMonth && (
          <button
            type="button"
            onClick={() => setMonth(thisMonth)}
            className="rounded-full px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
          >
            {t('week.today')}
          </button>
        )}
        {arrow(-1)}
        {arrow(1)}
      </div>

      <div className="mt-3 grid grid-cols-7 text-center text-[11px] font-medium uppercase text-zinc-400">
        {weekdays.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-y-1">
        {rows.flat().map((day) => {
          const trained = byDay.get(day)?.length ?? 0;
          const isSelected = selected === day;
          const faded = !inMonth(day);
          const label = new Date(`${day}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
          return (
            <div key={day} className="flex justify-center">
              <button
                type="button"
                disabled={!trained}
                onClick={() => onSelect(day)}
                aria-pressed={trained ? isSelected : undefined}
                aria-label={trained ? `${label}: ${t('history.workoutCount', { count: trained })}` : label}
                className={`relative flex h-9 w-9 items-center justify-center rounded-full text-sm tabular-nums transition ${
                  trained
                    ? `bg-blue-600 font-semibold text-white hover:bg-blue-500 active:scale-95 ${isSelected ? 'ring-2 ring-blue-600 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900' : ''}`
                    : day === today
                      ? 'font-semibold text-blue-600 ring-1 ring-inset ring-blue-500/60 dark:text-blue-400'
                      : 'text-zinc-700 dark:text-zinc-300'
                } ${faded ? 'opacity-35' : ''}`}
              >
                {Number(day.slice(8))}
                {trained > 1 && (
                  <span aria-hidden className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[9px] font-bold text-blue-600 shadow dark:bg-zinc-900 dark:text-blue-400">
                    {trained}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WorkoutRow({
  workout,
  exercises,
  locale,
  open,
  onToggle,
  onDelete,
}: {
  workout: Workout;
  exercises: Map<string, Exercise>;
  locale: string;
  open: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const { t } = useT();
  const catalog = useCatalog();
  const started = new Date(workout.startedAt);
  const duration = workoutDuration(workout);
  const volume = workoutVolume(workout);
  const sets = completedSets(workout).length;
  const minutes = duration === null ? null : Math.max(1, Math.round(duration / 60_000));
  const meta = [
    minutes === null ? null : t('history.minutes', { n: minutes }),
    t('log.setCount', { count: sets }),
    volume > 0 ? kg(volume, locale) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-zinc-900/[0.03] dark:hover:bg-white/[0.03]"
      >
        <span className="flex w-11 shrink-0 flex-col items-center rounded-xl bg-zinc-100 py-1 dark:bg-zinc-800">
          <span className="text-[10px] font-semibold uppercase text-zinc-500">
            {started.toLocaleDateString(locale, { weekday: 'short' })}
          </span>
          <span className="text-base font-bold leading-tight tabular-nums">{started.getDate()}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{workout.name}</span>
          <span className="block truncate text-xs text-zinc-500">{meta}</span>
        </span>
        <svg
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-300 ease-sheet ${open ? 'rotate-180' : ''}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="animate-fade-in space-y-2.5 px-3 pb-3">
          <p className="text-xs text-zinc-500">
            {started.toLocaleString(locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
          </p>
          {workout.exercises.map((e) => {
            const exercise = exercises.get(e.exerciseId);
            const done = e.sets.filter((s) => s.completed);
            return (
              <div key={e.id} className="flex items-start gap-3">
                <ExerciseThumb
                  name={exercise?.name ?? '?'}
                  catalogId={exercise?.catalogId ?? null}
                  catalog={catalog}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{exercise?.name ?? t('routine.missingExercise')}</p>
                  <p className="text-xs tabular-nums text-zinc-500">
                    {done.map((s) => setText(s.weightKg, s.reps)).join('  ·  ')}
                  </p>
                </div>
              </div>
            );
          })}
          {workout.notes && <p className="text-sm text-zinc-600 dark:text-zinc-400">{workout.notes}</p>}
          <div className="flex justify-end">
            <Btn size="sm" variant="danger" onClick={onDelete}>
              {t('history.delete')}
            </Btn>
          </div>
        </div>
      )}
    </li>
  );
}

/** "80×8", "×12" for bodyweight, "—" for a ticked set with nothing logged. */
function setText(weightKg: string, reps: string): string {
  if (weightKg && reps) return `${weightKg}×${reps}`;
  if (weightKg) return `${weightKg} kg`;
  if (reps) return `×${reps}`;
  return '—';
}

