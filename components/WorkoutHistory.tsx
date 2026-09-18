import { useMemo, useState } from 'react';
import {
  completedSets,
  setLabels,
  groupWorkoutsByWeek,
  shortDateRange,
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
  const [weeksShown, setWeeksShown] = useState(WEEKS_PER_PAGE);
  const [open, setOpen] = useState<string | null>(null);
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

  return (
    <section className="space-y-3">
      <h2 className="px-1 text-sm font-semibold">{t('history.title')}</h2>

      {weeks.length === 0 && (
        <p className="surface px-5 py-8 text-center text-sm text-zinc-500">{t('history.empty')}</p>
      )}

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
          <WorkoutList
            workouts={week.workouts}
            exercises={byId}
            open={open}
            onToggle={setOpen}
            onDelete={(workout) => void remove(workout)}
          />
        </div>
      ))}

      {weeks.length > weeksShown && (
        <Btn className="w-full justify-center" onClick={() => setWeeksShown((n) => n + WEEKS_PER_PAGE)}>
          {t('history.more')}
        </Btn>
      )}
    </section>
  );
}

/** A card of workout rows, one open at a time. Used by the history and by the day panel. */
export function WorkoutList({
  workouts,
  exercises,
  open,
  onToggle,
  onDelete,
}: {
  workouts: Workout[];
  exercises: Map<string, Exercise>;
  /** Id of the row that's expanded, if any. */
  open: string | null;
  onToggle: (id: string | null) => void;
  onDelete: (workout: Workout) => void;
}) {
  const { language } = useT();
  return (
    <ul className="surface divide-y divide-zinc-200/70 overflow-hidden dark:divide-white/5">
      {workouts.map((workout) => (
        <WorkoutRow
          key={workout.id}
          workout={workout}
          exercises={exercises}
          locale={LOCALES[language]}
          open={open === workout.id}
          onToggle={() => onToggle(open === workout.id ? null : workout.id)}
          onDelete={() => onDelete(workout)}
        />
      ))}
    </ul>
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
            const labels = setLabels(e.sets);
            const done = e.sets.map((set, i) => ({ set, label: labels[i] })).filter(({ set }) => set.completed);
            return (
              <div key={e.id} className="flex items-start gap-3">
                <ExerciseThumb
                  name={exercise?.name ?? '?'}
                  catalogId={exercise?.catalogId ?? null}
                  catalog={catalog}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{exercise?.name ?? t('routine.missingExercise')}</p>
                  {e.notes && <p className="truncate text-xs italic text-amber-700 dark:text-amber-300">{e.notes}</p>}
                  <p className="text-xs tabular-nums text-zinc-500">
                    {done
                      .map(({ set, label }) => `${label === 'W' ? 'W ' : ''}${setText(set.weightKg, set.reps)}`)
                      .join('  ·  ')}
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

