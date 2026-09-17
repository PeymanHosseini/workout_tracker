import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { completedSets, formatDuration, newId, todayISO, workoutsByDay } from '../lib/calc';
import { LOCALES } from '../lib/i18n';
import { useT } from '../lib/i18n-context';
import type { Exercise, Routine, WeekStartDay, Workout } from '../lib/types';
import type { FinishedWorkouts } from '../lib/use-finished-workouts';
import type { WorkoutLibrary } from '../lib/use-workout-library';
import type { WorkoutSessionApi } from '../lib/use-workout-session';
import { ActiveWorkout, useNow } from './ActiveWorkout';
import { WorkoutCalendar } from './WorkoutCalendar';
import { WorkoutList } from './WorkoutHistory';
import { RoutineEditor } from './RoutineEditor';
import { WorkoutHistory } from './WorkoutHistory';
import { Btn } from './ui';

type View = { kind: 'list' } | { kind: 'edit'; routine: Routine; isNew: boolean };

/**
 * Routines, the exercise library, and the workout being logged. While a workout runs, opening
 * the tab goes straight to it; "Routines" steps back to the list without stopping it.
 */
export function WorkoutTab({
  library,
  session,
  history,
  weekStartDay,
  onToast,
}: {
  library: WorkoutLibrary;
  session: WorkoutSessionApi;
  history: FinishedWorkouts;
  weekStartDay: WeekStartDay;
  onToast: (message: string) => void;
}) {
  const { t } = useT();
  const [view, setView] = useState<View>({ kind: 'list' });
  const [minimized, setMinimized] = useState(false);
  const [day, setDay] = useState(() => todayISO());
  const [openRow, setOpenRow] = useState<string | null>(null);
  // Which day the routine chooser is for (null = closed).
  const [picking, setPicking] = useState<string | null>(null);
  const active = session.session?.workout ?? null;

  if (library.status === 'idle' || library.status === 'loading') return <WorkoutSkeleton />;

  if (active?.finishedAt) return <PendingUpload api={session} />;

  if (active && !minimized) {
    return (
      <ActiveWorkout
        api={session}
        library={library}
        onToast={onToast}
        onMinimize={() => {
          setMinimized(true);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  if (library.status === 'error') {
    return (
      <div className="surface mx-auto max-w-3xl px-5 py-10 text-center">
        <p className="text-sm text-zinc-600 dark:text-zinc-300">{t('workout.loadFailed')}</p>
        <Btn className="mt-4" onClick={() => void library.reload()}>
          {t('workout.retry')}
        </Btn>
      </div>
    );
  }

  if (view.kind === 'edit') {
    return (
      <RoutineEditor
        key={view.routine.id}
        initial={view.routine}
        isNew={view.isNew}
        library={library}
        onToast={onToast}
        onDone={() => {
          setView({ kind: 'list' });
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  const startNew = () =>
    setView({ kind: 'edit', isNew: true, routine: { id: newId(), name: '', notes: '', exercises: [] } });

  /** `forDay` logs a workout you forgot on an earlier date. */
  function start(routine: Routine | null, forDay?: string) {
    setPicking(null);
    if (active) onToast(t('workout.alreadyActive'));
    else session.start(routine, t('workout.emptyName'), forDay);
    setMinimized(false);
    window.scrollTo({ top: 0 });
  }

  async function deleteWorkout(workout: Workout) {
    if (!window.confirm(t('confirm.deleteWorkout', { name: workout.name }))) return;
    try {
      await history.remove(workout.id);
      onToast(t('toast.workoutDeleted'));
    } catch {
      onToast(t('workout.saveFailed'));
    }
  }

  async function deleteRoutine(routine: Routine) {
    if (!window.confirm(t('confirm.deleteRoutine', { name: routine.name }))) return;
    try {
      await library.deleteRoutine(routine.id);
      onToast(t('toast.routineDeleted'));
    } catch {
      onToast(t('workout.saveFailed'));
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <section className="space-y-3">
        <WorkoutCalendar
          workouts={history.workouts}
          weekStartDay={weekStartDay}
          selected={day}
          onSelect={(next) => {
            setDay(next);
            setOpenRow(null);
          }}
          onStart={() => (library.routines.length ? setPicking(todayISO()) : start(null))}
        />
        <DayPanel
          day={day}
          workouts={workoutsByDay(history.workouts).get(day) ?? []}
          exercises={library.exercises}
          openRow={openRow}
          onToggleRow={setOpenRow}
          onDelete={(workout) => void deleteWorkout(workout)}
          onLog={() => (library.routines.length ? setPicking(day) : start(null, day))}
        />
        {active && <ResumeBanner startedAt={active.startedAt} name={active.name} onResume={() => setMinimized(false)} />}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 className="text-sm font-semibold">{t('workout.routines')}</h2>
          <Btn size="sm" onClick={startNew}>
            <span aria-hidden>+</span> {t('workout.newRoutine')}
          </Btn>
        </div>

        {library.routines.length === 0 ? (
          <div className="surface px-5 py-10 text-center">
            <p className="font-semibold text-zinc-700 dark:text-zinc-300">{t('workout.routinesEmpty')}</p>
            <p className="mt-1 text-sm text-zinc-500">{t('workout.routinesEmptyHint')}</p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {library.routines.map((routine) => (
              <RoutineCard
                key={routine.id}
                routine={routine}
                exercises={library.exercises}
                onStart={() => start(routine)}
                onEdit={() => setView({ kind: 'edit', isNew: false, routine })}
                onDelete={() => void deleteRoutine(routine)}
              />
            ))}
          </ul>
        )}
      </section>

      {picking && (
        <RoutinePicker
          routines={library.routines}
          day={picking}
          onPick={(routine) => start(routine, picking)}
          onClose={() => setPicking(null)}
        />
      )}

      <WorkoutHistory
        history={history}
        exercises={library.exercises}
        weekStartDay={weekStartDay}
        onToast={onToast}
      />

    </div>
  );
}

function RoutineCard({
  routine,
  exercises,
  onStart,
  onEdit,
  onDelete,
}: {
  routine: Routine;
  exercises: Exercise[];
  onStart: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useT();
  const names = useMemo(() => {
    const byId = new Map(exercises.map((e) => [e.id, e.name]));
    return routine.exercises.map((e) => byId.get(e.exerciseId) ?? t('routine.missingExercise')).join(', ');
  }, [routine, exercises, t]);

  return (
    <li className="surface group relative flex flex-col">
      <button type="button" onClick={onEdit} className="flex-1 rounded-2xl p-5 pr-12 text-left" title={t('workout.edit')}>
        <p className="truncate text-base font-semibold">{routine.name}</p>
        <p className="mt-0.5 text-xs font-medium text-zinc-500">
          {t('workout.exerciseCount', { count: routine.exercises.length })}
        </p>
        {names && <p className="mt-2 line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">{names}</p>}
      </button>
      <div className="px-5 pb-5">
        <Btn variant="primary" className="w-full justify-center" onClick={onStart} disabled={routine.exercises.length === 0}>
          <PlayIcon />
          {t('workout.start')}
        </Btn>
      </div>
      <button
        type="button"
        onClick={onDelete}
        aria-label={t('workout.delete')}
        title={t('workout.delete')}
        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400 sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
        </svg>
      </button>
    </li>
  );
}

function WorkoutSkeleton() {
  return (
    <div aria-busy="true" className="mx-auto w-full max-w-3xl space-y-3 animate-[fade-in_200ms_150ms_both]">
      <div className="h-6" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="surface h-28 animate-pulse" />
        <div className="surface h-28 animate-pulse" />
      </div>
      <div className="surface h-14 animate-pulse" />
    </div>
  );
}

function PlayIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" />
    </svg>
  );
}

function ResumeBanner({ name, startedAt, onResume }: { name: string; startedAt: string; onResume: () => void }) {
  const { t } = useT();
  const now = useNow(1000);
  return (
    <button
      type="button"
      onClick={onResume}
      className="surface flex w-full items-center justify-between gap-3 px-5 py-4 text-left ring-2 ring-emerald-500/40 transition active:scale-[0.99]"
    >
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
          <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
          {t('workout.inProgress')}
        </span>
        <span className="mt-0.5 block truncate font-semibold">{name}</span>
      </span>
      <span className="flex shrink-0 items-center gap-3">
        <span className="text-lg font-bold tabular-nums">{formatDuration(now - Date.parse(startedAt))}</span>
        <span className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white">{t('workout.resume')}</span>
      </span>
    </button>
  );
}

/** A finished workout the server hasn't confirmed yet. It's kept on the device until it has. */
function PendingUpload({ api }: { api: WorkoutSessionApi }) {
  const { t } = useT();
  const workout = api.session!.workout;
  const duration = Date.parse(workout.finishedAt!) - Date.parse(workout.startedAt);

  function discard() {
    if (window.confirm(t('confirm.discardWorkout'))) api.discard();
  }

  return (
    <div className="surface mx-auto max-w-3xl px-5 py-8 text-center">
      <p className="font-semibold">{t('log.pendingTitle')}</p>
      <p className="mt-1 text-sm text-zinc-500">
        {workout.name} · {formatDuration(duration)} · {t('log.setCount', { count: completedSets(workout).length })}
      </p>
      <p className="mx-auto mt-3 max-w-sm text-sm text-zinc-600 dark:text-zinc-400">{t('log.pendingHint')}</p>
      <div className="mt-5 flex justify-center gap-2">
        <Btn variant="primary" disabled={api.uploading} onClick={() => void api.retry()}>
          {api.uploading ? t('log.uploading') : t('log.retry')}
        </Btn>
        <Btn variant="danger" disabled={api.uploading} onClick={discard}>
          {t('log.discard')}
        </Btn>
      </div>
    </div>
  );
}

/** The chosen day: what was trained, or a way to log a session you forgot. */
function DayPanel({
  day,
  workouts,
  exercises,
  openRow,
  onToggleRow,
  onDelete,
  onLog,
}: {
  day: string;
  workouts: Workout[];
  exercises: Exercise[];
  openRow: string | null;
  onToggleRow: (id: string | null) => void;
  onDelete: (workout: Workout) => void;
  onLog: () => void;
}) {
  const { t, language } = useT();
  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const isToday = day === todayISO();
  const label = new Date(`${day}T12:00:00`).toLocaleDateString(LOCALES[language], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="space-y-2">
      <p className="px-1 text-xs font-semibold uppercase tracking-widest text-zinc-500">
        {isToday ? `${t('week.today')} · ${label}` : label}
      </p>
      {workouts.length > 0 ? (
        <WorkoutList workouts={workouts} exercises={byId} open={openRow} onToggle={onToggleRow} onDelete={onDelete} />
      ) : (
        <button
          type="button"
          onClick={onLog}
          className="surface flex w-full items-center justify-center gap-2 py-3 text-sm font-medium text-blue-600 transition hover:bg-zinc-900/[0.03] active:scale-[0.99] dark:text-blue-400 dark:hover:bg-white/[0.03]"
        >
          <span aria-hidden className="text-lg leading-none">+</span>
          {isToday ? t('day.logToday') : t('day.logPast')}
        </button>
      )}
    </div>
  );
}

/** Which routine the forgotten workout followed (or none). */
function RoutinePicker({
  routines,
  day,
  onPick,
  onClose,
}: {
  routines: Routine[];
  day: string;
  onPick: (routine: Routine | null) => void;
  onClose: () => void;
}) {
  const { t, language } = useT();
  const label = new Date(`${day}T12:00:00`).toLocaleDateString(LOCALES[language], { weekday: 'long', day: 'numeric', month: 'long' });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Portalled: a fixed overlay inside the transformed `.app-page` would be re-anchored to it.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={t('day.pickRoutine')}>
      <div onClick={onClose} className="sheet-backdrop absolute inset-0 animate-[fade-in_200ms_both] bg-zinc-950/30 dark:bg-black/55" />
      <div className="sheet relative w-full max-w-md animate-fade-up overflow-hidden rounded-t-3xl border border-zinc-200 shadow-2xl dark:border-zinc-800 sm:rounded-3xl">
        <div className="px-5 pb-1 pt-5">
          <h2 className="font-semibold">{t('day.pickRoutine')}</h2>
          <p className="mt-0.5 text-xs text-zinc-500">{label}</p>
        </div>
        <ul className="max-h-[60dvh] overflow-y-auto p-2">
          {routines.map((routine) => (
            <li key={routine.id}>
              <button
                type="button"
                onClick={() => onPick(routine)}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-zinc-900/[0.04] dark:hover:bg-white/[0.05]"
              >
                <span className="truncate text-sm font-medium">{routine.name}</span>
                <span className="shrink-0 text-xs text-zinc-500">
                  {t('workout.exerciseCount', { count: routine.exercises.length })}
                </span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => onPick(null)}
              className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
            >
              {t('workout.startEmpty')}
            </button>
          </li>
        </ul>
        <div className="border-t border-zinc-200/80 p-3 dark:border-white/5">
          <Btn className="w-full justify-center" onClick={onClose}>
            {t('routine.cancel')}
          </Btn>
        </div>
      </div>
    </div>,
    document.body,
  );
}
