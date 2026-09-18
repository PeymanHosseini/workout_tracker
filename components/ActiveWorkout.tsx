import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  bestSet,
  completedSets,
  emptySet,
  formatDuration,
  formatPrevious,
  moveItem,
  overloadTargets,
  restRemaining,
  setLabels,
  toggleSetDone,
  workoutExercise,
  workoutVolume,
} from '../lib/calc';
import { DEFAULT_REST_SECONDS, DURATION_OPTIONS, REST_STEP_SECONDS, SET_RULES, TARGET_SETS } from '../lib/constants';
import { LOCALES } from '../lib/i18n';
import { useT } from '../lib/i18n-context';
import type { Exercise, LastPerformance, PreviousSet, Workout, WorkoutExercise, WorkoutSet } from '../lib/types';
import type { WorkoutLibrary } from '../lib/use-workout-library';
import type { SyncState, WorkoutSessionApi } from '../lib/use-workout-session';
import { Dropdown } from './Dropdown';
import { ExerciseThumb, useCatalog } from './ExerciseThumb';
import type { CatalogExercise } from '../lib/exercise-catalog';
import { ExercisePicker } from './ExercisePicker';
import { exerciseMeta, optionToRest, restOptions, restToOption } from './exercise-labels';
import { ExerciseNote } from './ExerciseNote';
import { NumberInput } from './NumberInput';
import { SetMenu } from './SetMenu';
import { playRestOver, primeRestSound } from './rest-sound';
import { Btn } from './ui';

/** Current time, re-rendering every `intervalMs`. Only used after load, so no SSR mismatch. */
export function useNow(intervalMs: number, active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, active]);
  return now;
}

/** The workout being logged: clock, exercises with their sets, and the rest timer. */
export function ActiveWorkout({
  api,
  library,
  onMinimize,
  onToast,
}: {
  api: WorkoutSessionApi;
  library: WorkoutLibrary;
  onMinimize: () => void;
  onToast: (message: string) => void;
}) {
  const { t, language } = useT();
  const session = api.session!;
  const workout = session.workout;
  const now = useNow(1000);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const catalog = useCatalog();

  const startedLabel = new Date(workout.startedAt).toLocaleDateString(LOCALES[language], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const byId = useMemo(() => new Map(library.exercises.map((e) => [e.id, e])), [library.exercises]);
  const inWorkout = useMemo(() => new Set(workout.exercises.map((e) => e.exerciseId)), [workout.exercises]);
  const done = completedSets(workout);
  const volume = workoutVolume(workout);

  function patchExercise(id: string, change: (e: WorkoutExercise) => WorkoutExercise) {
    api.update((w) => ({ ...w, exercises: w.exercises.map((e) => (e.id === id ? change(e) : e)) }));
  }

  function patchSet(exerciseId: string, setId: string, change: (s: WorkoutSet) => WorkoutSet) {
    patchExercise(exerciseId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? change(s) : s)) }));
  }

  function tickSet(exercise: WorkoutExercise, set: WorkoutSet, previous: PreviousSet | undefined) {
    patchSet(exercise.id, set.id, (s) => toggleSetDone(s, previous));
    // Rest starts when a set is ticked done — not when one is unticked, and never for a workout
    // that's being written up after the fact.
    if (session.backdated || set.completed || !exercise.restSeconds) return;
    primeRestSound();
    api.startRest(exercise.restSeconds);
  }

  function moveExercise(index: number, to: number) {
    api.update((w) => ({ ...w, exercises: moveItem(w.exercises, index, to) }));
  }

  function addExercises(ids: string[]) {
    api.update((w) => ({
      ...w,
      exercises: [...w.exercises, ...ids.map((id) => workoutExercise(id, DEFAULT_REST_SECONDS, TARGET_SETS.initial))],
    }));
    setPickerOpen(false);
  }

  function discard() {
    if (!window.confirm(t('confirm.discardWorkout'))) return;
    api.discard();
    onToast(t('toast.workoutDiscarded'));
  }

  async function finish() {
    const unticked = workout.exercises.some((e) => e.sets.some((s) => !s.completed));
    if (done.length === 0) {
      onToast(t('log.nothingDone'));
      return;
    }
    if (unticked && !window.confirm(t('confirm.finishIncomplete'))) return;
    setFinishing(true);
    const result = await api.finish();
    setFinishing(false);
    if (result === 'pending') onToast(t('toast.workoutPending'));
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 pb-32">
      <section className="surface p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
              {!session.backdated && (
                <span aria-hidden className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              )}
              {session.backdated ? t('log.loggingFor', { date: startedLabel }) : t('workout.inProgress')}
            </p>
            <h1 className="mt-1 truncate text-xl font-bold tracking-tight">{workout.name}</h1>
            <SyncLine state={api.syncState} />
          </div>
          <button
            type="button"
            onClick={onMinimize}
            className="shrink-0 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            {t('log.minimize')}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3">
          {session.backdated ? (
            <div className="track rounded-xl px-3 py-2">
              <p className="truncate text-[11px] font-medium uppercase tracking-wide text-zinc-500">{t('log.duration')}</p>
              <Dropdown
                label={t('log.duration')}
                value={String(session.durationMinutes)}
                options={DURATION_OPTIONS.map((m) => ({ value: String(m), label: t('history.minutes', { n: m }) }))}
                onChange={(value) => api.setDuration(Number(value))}
              />
            </div>
          ) : (
            <Stat label={t('log.duration')} value={formatDuration(now - Date.parse(workout.startedAt))} />
          )}
          <Stat label={t('log.setsDone')} value={String(done.length)} />
          <Stat label={t('log.volume')} value={volume ? Math.round(volume).toLocaleString() : '—'} unit={volume ? 'kg' : ''} />
        </div>

        <div className="mt-4 flex gap-2">
          <Btn variant="primary" className="flex-1 justify-center" disabled={finishing} onClick={() => void finish()}>
            {finishing ? t('log.uploading') : t('log.finish')}
          </Btn>
          <Btn variant="danger" onClick={discard} disabled={finishing}>
            {t('log.discard')}
          </Btn>
        </div>
      </section>

      {workout.exercises.length === 0 && (
        <p className="surface px-5 py-8 text-center text-sm text-zinc-500">{t('log.noExercises')}</p>
      )}

      {workout.exercises.map((exercise, index) => (
        <ExerciseCard
          key={exercise.id}
          item={exercise}
          index={index}
          count={workout.exercises.length}
          onMove={(to) => moveExercise(index, to)}
          exercise={byId.get(exercise.exerciseId)}
          catalog={catalog}
          last={api.previous[exercise.exerciseId]}
          onRest={(restSeconds) => patchExercise(exercise.id, (e) => ({ ...e, restSeconds }))}
          onSetChange={(setId, change) => patchSet(exercise.id, setId, change)}
          onTick={(set, prev) => tickSet(exercise, set, prev)}
          onAddSet={() => patchExercise(exercise.id, (e) => ({ ...e, sets: [...e.sets, emptySet()] }))}
          onRemoveSet={(setId) =>
            patchExercise(exercise.id, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== setId) }))
          }
          onNote={(notes) => patchExercise(exercise.id, (e) => ({ ...e, notes }))}
          onRemove={() => {
            if (!window.confirm(t('confirm.removeWorkoutExercise'))) return;
            api.update((w) => ({ ...w, exercises: w.exercises.filter((e) => e.id !== exercise.id) }));
          }}
        />
      ))}

      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 py-3.5 text-sm font-medium text-blue-600 transition-colors hover:border-blue-400 hover:bg-blue-50/60 dark:border-zinc-700 dark:text-blue-400 dark:hover:border-blue-500/60 dark:hover:bg-blue-500/10"
      >
        <span aria-hidden className="text-lg leading-none">+</span>
        {t('routine.addExercise')}
      </button>

      <ExercisePicker
        open={pickerOpen}
        exercises={library.exercises}
        alreadyInRoutine={inWorkout}
        onCreate={library.createExercise}
        onRestore={library.restoreExercise}
        onAdd={addExercises}
        onClose={() => setPickerOpen(false)}
        onError={() => onToast(t('workout.saveFailed'))}
      />

      <RestTimer api={api} />
    </div>
  );
}

/** Where the workout in progress stands with the server — quiet unless it matters. */
function SyncLine({ state }: { state: SyncState }) {
  const { t } = useT();
  if (state === 'local' || state === 'saving') return null;
  const tone =
    state === 'synced'
      ? 'text-zinc-500'
      : state === 'offline'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-blue-600 dark:text-blue-400';
  const key = state === 'synced' ? 'sync.workoutSynced' : state === 'offline' ? 'sync.workoutOffline' : 'sync.workoutElsewhere';
  return <p className={`mt-1 text-xs ${tone}`}>{t(key)}</p>;
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="track rounded-xl px-3 py-2">
      <p className="truncate text-[11px] font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="text-lg font-bold tabular-nums">
        {value}
        {unit && <span className="ml-1 text-xs font-normal text-zinc-500">{unit}</span>}
      </p>
    </div>
  );
}

/**
 * Last session at a glance, and what would beat it — so the numbers to push for are in view
 * before the first set (progressive overload).
 */
function LastTime({ last }: { last: LastPerformance }) {
  const { t, language } = useT();
  const best = bestSet(last.sets);
  if (!best) return null;
  const date = new Date(last.finishedAt).toLocaleDateString(LOCALES[language], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const targets = overloadTargets(best);
  return (
    <div className="mt-3 rounded-xl bg-blue-500/[0.07] px-3 py-2 text-xs dark:bg-blue-400/10">
      <p className="text-zinc-600 dark:text-zinc-300">
        <span className="font-semibold">{t('log.lastTime', { date })}</span>{' '}
        {t('log.lastSummary', { sets: last.sets.length, best: formatSet(best, t) })}
      </p>
      {targets.length > 0 && (
        <p className="mt-0.5 font-medium text-blue-700 dark:text-blue-300">
          {t('log.beatIt', { targets: targets.map((target) => formatSet(target, t)).join(t('log.or')) })}
        </p>
      )}
    </div>
  );
}

/** "100 kg × 6", or "12 reps" for bodyweight. */
function formatSet(set: PreviousSet, t: ReturnType<typeof useT>['t']): string {
  if (set.weightKg === null || set.weightKg === 0) return t('log.repsOnly', { reps: set.reps ?? 0 });
  return set.reps === null ? `${set.weightKg} kg` : `${set.weightKg} kg × ${set.reps}`;
}

const setGrid = 'grid grid-cols-[1.75rem_minmax(0,1fr)_4.25rem_3.75rem_2.5rem] items-center gap-2';

function ExerciseCard({
  item,
  index,
  count,
  onMove,
  exercise,
  catalog,
  last,
  onRest,
  onSetChange,
  onTick,
  onAddSet,
  onRemoveSet,
  onRemove,
  onNote,
}: {
  item: WorkoutExercise;
  index: number;
  count: number;
  onMove: (to: number) => void;
  exercise: Exercise | undefined;
  catalog: CatalogExercise[] | null;
  last: LastPerformance | undefined;
  onRest: (seconds: number | null) => void;
  onSetChange: (setId: string, change: (s: WorkoutSet) => WorkoutSet) => void;
  onTick: (set: WorkoutSet, previous: PreviousSet | undefined) => void;
  onAddSet: () => void;
  onRemoveSet: (setId: string) => void;
  onRemove: () => void;
  onNote: (note: string) => void;
}) {
  const { t } = useT();
  const meta = exercise ? exerciseMeta(exercise, t) : '';
  const previous = last?.sets ?? [];
  const labels = setLabels(item.sets);
  const inputClass =
    'field w-full rounded-lg border px-2 py-1.5 text-center text-sm font-semibold tabular-nums outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20';

  return (
    <section className="surface p-4">
      <div className="flex items-start justify-between gap-3">
        {exercise && (
          <ExerciseThumb name={exercise.name} catalogId={exercise.catalogId} catalog={catalog} size="md" zoomable />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-blue-600 dark:text-blue-400">
            {exercise?.name ?? t('routine.missingExercise')}
          </h2>
          {meta && <p className="truncate text-xs text-zinc-500">{meta}</p>}
        </div>
        <div className="flex shrink-0 items-center">
          <HeaderButton label={t('routine.moveUp')} disabled={index === 0} onClick={() => onMove(index - 1)} path="M18 15l-6-6-6 6" />
          <HeaderButton label={t('routine.moveDown')} disabled={index === count - 1} onClick={() => onMove(index + 1)} path="M6 9l6 6 6-6" />
          <HeaderButton label={t('log.removeExercise')} danger onClick={onRemove} path="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
        </div>
      </div>

      {last && <LastTime last={last} />}

      <ExerciseNote value={item.notes} onChange={onNote} />

      <div className="mt-2 flex items-center gap-2">
        <svg className="h-4 w-4 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2 2M10 2h4" />
        </svg>
        <span className="text-xs text-zinc-500">{t('log.restTimer')}</span>
        <Dropdown
          label={t('log.restTimer')}
          value={restToOption(item.restSeconds)}
          options={restOptions(t)}
          onChange={(value) => onRest(optionToRest(value))}
        />
      </div>

      <div className={`${setGrid} mt-4 px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500`}>
        <span className="text-center">{t('log.set')}</span>
        <span>{t('log.previous')}</span>
        <span className="text-center">{t('log.kg')}</span>
        <span className="text-center">{t('log.reps')}</span>
        <span className="sr-only">{t('log.done')}</span>
      </div>

      <ol className="mt-1 space-y-1">
        {item.sets.map((set, setIndex) => {
          // Warm-ups don't take a number and don't consume a "Previous" row.
          const prev = previous[workingBefore(item.sets, setIndex)];
          const prevText = formatPrevious(prev);
          return (
            <li
              key={set.id}
              className={`group ${setGrid} rounded-xl px-1 py-1 transition-colors ${
                set.completed ? 'bg-emerald-500/10 dark:bg-emerald-400/10' : ''
              }`}
            >
              <SetMenu
                label={labels[setIndex]}
                kind={set.kind}
                onKind={(kind) => onSetChange(set.id, (s) => ({ ...s, kind }))}
                onRemove={() => onRemoveSet(set.id)}
              />
              <span className="truncate text-sm tabular-nums text-zinc-400 dark:text-zinc-500">{prevText || '—'}</span>
              <NumberInput
                rule={SET_RULES.weightKg}
                value={set.weightKg}
                onValueChange={(weightKg) => onSetChange(set.id, (s) => ({ ...s, weightKg }))}
                placeholder={prev?.weightKg != null ? String(prev.weightKg) : '—'}
                aria-label={`${t('log.set')} ${labels[setIndex]} ${t('log.kg')}`}
                className={inputClass}
              />
              <NumberInput
                rule={SET_RULES.reps}
                value={set.reps}
                onValueChange={(reps) => onSetChange(set.id, (s) => ({ ...s, reps }))}
                placeholder={prev?.reps != null ? String(prev.reps) : '—'}
                aria-label={`${t('log.set')} ${labels[setIndex]} ${t('log.reps')}`}
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => onTick(set, prev)}
                aria-pressed={set.completed}
                aria-label={set.completed ? t('log.undo') : t('log.done')}
                className={`flex h-9 w-9 items-center justify-center justify-self-end rounded-lg transition active:scale-90 ${
                  set.completed
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'bg-zinc-200/80 text-zinc-500 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700'
                }`}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 13l4 4L19 7" />
                </svg>
              </button>
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={onAddSet}
        className="track mt-3 w-full rounded-xl py-2 text-sm font-medium text-zinc-700 transition hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
      >
        + {t('log.addSet')}
      </button>
    </section>
  );
}

/**
 * The rest countdown, pinned to the bottom of the screen. It runs off an end time rather than a
 * ticking counter, so a locked phone or a background tab still shows the right number on return.
 */
/** How many working sets come before this one — which "Previous" row it lines up with. */
function workingBefore(sets: WorkoutSet[], index: number): number {
  return sets.slice(0, index).filter((s) => s.kind !== 'warmup').length;
}

function HeaderButton({
  label,
  path,
  onClick,
  disabled = false,
  danger = false,
}: {
  label: string;
  path: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition disabled:opacity-25 disabled:hover:bg-transparent ${
        danger
          ? 'hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400'
          : 'hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
      }`}
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={path} />
      </svg>
    </button>
  );
}

function RestTimer({ api }: { api: WorkoutSessionApi }) {
  const { t } = useT();
  const endsAt = api.session?.restEndsAt ?? null;
  const total = api.session?.restTotal ?? 0;
  const now = useNow(250, endsAt !== null);
  const [mounted, setMounted] = useState(false);
  const signalled = useRef<number | null>(null);
  useEffect(() => setMounted(true), []);

  // `now` can be up to one tick old when a timer starts; never show more than its length.
  const remaining = endsAt === null ? 0 : Math.min(total, restRemaining(endsAt, now));
  const over = endsAt !== null && remaining === 0;

  // Signal once per timer. One that ended long ago (restored after a reload) stays quiet.
  useEffect(() => {
    if (!over || endsAt === null || signalled.current === endsAt) return;
    signalled.current = endsAt;
    if (Date.now() - endsAt < 5000) playRestOver();
  }, [over, endsAt]);

  // Then get the bar out of the way.
  useEffect(() => {
    if (!over) return;
    const id = window.setTimeout(api.stopRest, 4000);
    return () => window.clearTimeout(id);
  }, [over, api.stopRest]);

  if (!mounted || endsAt === null) return null;
  const progress = total > 0 ? Math.min(1, remaining / total) : 0;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4" role="timer" aria-live="off">
      <div
        className={`popover pointer-events-auto w-full max-w-md animate-fade-up overflow-hidden rounded-2xl border shadow-xl ${
          over ? 'ring-2 ring-emerald-500' : ''
        }`}
      >
        <div className="h-1 bg-zinc-200/70 dark:bg-zinc-800">
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-violet-500 transition-[width] duration-300 ease-linear"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <div className="flex items-center gap-2 px-3 py-2.5">
          <div className="min-w-0 flex-1 pl-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">{t('log.rest')}</p>
            <p
              className={`text-2xl font-bold tabular-nums ${over ? 'text-emerald-600 dark:text-emerald-400' : ''}`}
              aria-live={over ? 'assertive' : 'off'}
            >
              {over ? t('log.restOver') : formatDuration(remaining * 1000)}
            </p>
          </div>
          {!over && (
            <>
              <TimerButton label={t('log.restMinus', { n: REST_STEP_SECONDS })} onClick={() => api.adjustRest(-REST_STEP_SECONDS)} />
              <TimerButton label={t('log.restPlus', { n: REST_STEP_SECONDS })} onClick={() => api.adjustRest(REST_STEP_SECONDS)} />
            </>
          )}
          <button
            type="button"
            onClick={api.stopRest}
            className="rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-blue-500 active:scale-95"
          >
            {over ? t('settings.close') : t('log.skip')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function TimerButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="track rounded-xl px-2.5 py-2 text-sm font-semibold tabular-nums text-zinc-700 transition active:scale-95 dark:text-zinc-200"
    >
      {label}
    </button>
  );
}

/** Header pill while a workout runs on another tab: shows the clock, taps back to the workout. */
export function WorkoutChip({ workout, onOpen }: { workout: Workout; onOpen: () => void }) {
  const { t } = useT();
  const now = useNow(1000);
  return (
    <button
      type="button"
      onClick={onOpen}
      title={t('workout.resume')}
      className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold tabular-nums text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-400"
    >
      <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
      {workout.finishedAt ? t('log.uploading') : formatDuration(now - Date.parse(workout.startedAt))}
    </button>
  );
}
