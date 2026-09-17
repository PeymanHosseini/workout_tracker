import { useMemo, useState } from 'react';
import {
  bestSet,
  completedSets,
  formatDuration,
  groupWorkoutsByWeek,
  shortDateRange,
  weeksAgo,
  workoutDuration,
  workoutSetNumbers,
  workoutVolume,
} from '../lib/calc';
import { LOCALES } from '../lib/i18n';
import { useT } from '../lib/i18n-context';
import type { Exercise, Workout, WeekStartDay } from '../lib/types';
import type { WorkoutHistoryApi } from '../lib/use-workout-history';
import { Btn } from './ui';

/**
 * Past workouts by week — "what did I do last week?". Each workout folds open to show every set.
 */
export function WorkoutHistory({
  history,
  exercises,
  weekStartDay,
  onToast,
}: {
  history: WorkoutHistoryApi;
  exercises: Exercise[];
  weekStartDay: WeekStartDay;
  onToast: (message: string) => void;
}) {
  const { t, language } = useT();
  const locale = LOCALES[language];
  const weeks = useMemo(() => groupWorkoutsByWeek(history.workouts, weekStartDay), [history.workouts, weekStartDay]);
  const names = useMemo(() => new Map(exercises.map((e) => [e.id, e.name])), [exercises]);
  const [open, setOpen] = useState<string | null>(null);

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

  return (
    <section className="space-y-3">
      <h2 className="px-1 text-sm font-semibold">{t('history.title')}</h2>

      {(history.status === 'idle' || history.status === 'loading') && (
        <div className="surface h-24 animate-pulse" aria-busy="true" />
      )}

      {history.status === 'error' && (
        <div className="surface px-5 py-6 text-center">
          <p className="text-sm text-zinc-500">{t('history.loadFailed')}</p>
          <Btn size="sm" className="mt-3" onClick={() => void history.reload()}>
            {t('workout.retry')}
          </Btn>
        </div>
      )}

      {history.status === 'ready' && weeks.length === 0 && (
        <p className="surface px-5 py-8 text-center text-sm text-zinc-500">{t('history.empty')}</p>
      )}

      {weeks.map((week) => {
        const sets = week.workouts.reduce((n, w) => n + completedSets(w).length, 0);
        return (
          <div key={week.start} className="space-y-2">
            <div className="flex items-baseline justify-between px-1 pt-1">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
                {weekLabel(week.start, week.end)}
              </h3>
              <p className="text-xs text-zinc-500">
                {t('history.workoutCount', { count: week.workouts.length })} · {t('log.setCount', { count: sets })}
              </p>
            </div>
            <ul className="space-y-2">
              {week.workouts.map((workout) => (
                <WorkoutCard
                  key={workout.id}
                  workout={workout}
                  names={names}
                  locale={locale}
                  open={open === workout.id}
                  onToggle={() => setOpen((current) => (current === workout.id ? null : workout.id))}
                  onDelete={() => void remove(workout)}
                />
              ))}
            </ul>
          </div>
        );
      })}

      {history.status === 'ready' && history.hasMore && (
        <Btn className="w-full justify-center" disabled={history.loadingMore} onClick={() => void history.loadMore()}>
          {history.loadingMore ? t('history.loading') : t('history.more')}
        </Btn>
      )}
    </section>
  );
}

function WorkoutCard({
  workout,
  names,
  locale,
  open,
  onToggle,
  onDelete,
}: {
  workout: Workout;
  names: Map<string, string>;
  locale: string;
  open: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const { t } = useT();
  const started = new Date(workout.startedAt);
  const duration = workoutDuration(workout);
  const volume = workoutVolume(workout);
  const setCount = completedSets(workout).length;
  const exerciseName = (id: string) => names.get(id) ?? t('routine.missingExercise');

  return (
    <li className="surface overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full px-4 py-3.5 text-left transition-colors hover:bg-zinc-900/[0.03] dark:hover:bg-white/[0.03]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              {started.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' })} ·{' '}
              {started.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
            </p>
            <p className="mt-0.5 truncate font-semibold">{workout.name}</p>
          </div>
          <svg
            className={`mt-1 h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-300 ease-sheet ${open ? 'rotate-180' : ''}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
          {duration !== null && <span className="tabular-nums">⏱ {formatDuration(duration)}</span>}
          <span>{t('log.setCount', { count: setCount })}</span>
          {volume > 0 && <span className="tabular-nums">{Math.round(volume).toLocaleString(locale)} kg</span>}
        </div>

        {!open && (
          <ul className="mt-2 space-y-0.5 text-sm text-zinc-600 dark:text-zinc-400">
            {workout.exercises.map((e) => {
              const best = bestSet(workoutSetNumbers(e.sets));
              return (
                <li key={e.id} className="flex justify-between gap-3">
                  <span className="truncate">
                    <span className="tabular-nums text-zinc-400">{e.sets.filter((s) => s.completed).length} × </span>
                    {exerciseName(e.exerciseId)}
                  </span>
                  {best && <span className="shrink-0 tabular-nums">{setText(best.weightKg, best.reps)}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </button>

      {open && (
        <div className="animate-fade-in border-t border-zinc-200/70 px-4 pb-4 pt-3 dark:border-white/5">
          <div className="space-y-4">
            {workout.exercises.map((e) => (
              <div key={e.id}>
                <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">{exerciseName(e.exerciseId)}</p>
                <ol className="mt-1 space-y-0.5">
                  {e.sets
                    .filter((s) => s.completed)
                    .map((s, i) => (
                      <li key={s.id} className="flex items-center gap-3 text-sm tabular-nums">
                        <span className="w-5 text-center text-xs font-semibold text-zinc-400">{i + 1}</span>
                        <span>{setText(s.weightKg === '' ? null : Number(s.weightKg), s.reps === '' ? null : Number(s.reps))}</span>
                      </li>
                    ))}
                </ol>
              </div>
            ))}
            {workout.notes && <p className="text-sm text-zinc-600 dark:text-zinc-400">{workout.notes}</p>}
          </div>
          <div className="mt-4 flex justify-end">
            <Btn size="sm" variant="danger" onClick={onDelete}>
              {t('history.delete')}
            </Btn>
          </div>
        </div>
      )}
    </li>
  );
}

/** "100 kg × 5", "× 12" for bodyweight, "—" for a ticked set with nothing logged. */
function setText(kg: number | null, reps: number | null): string {
  if (kg !== null && reps !== null) return `${kg} kg × ${reps}`;
  if (kg !== null) return `${kg} kg`;
  if (reps !== null) return `× ${reps}`;
  return '—';
}
