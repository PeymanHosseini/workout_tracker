import { useMemo, useState } from 'react';
import { newId } from '../lib/calc';
import { useT } from '../lib/i18n-context';
import type { Exercise, Routine } from '../lib/types';
import type { WorkoutLibrary } from '../lib/use-workout-library';
import { exerciseMeta } from './exercise-labels';
import { RoutineEditor } from './RoutineEditor';
import { Btn } from './ui';

type View = { kind: 'list' } | { kind: 'edit'; routine: Routine; isNew: boolean };

/** Routines and the exercise library. Logging a workout from a routine comes next. */
export function WorkoutTab({ library, onToast }: { library: WorkoutLibrary; onToast: (message: string) => void }) {
  const { t } = useT();
  const [view, setView] = useState<View>({ kind: 'list' });

  if (library.status === 'idle' || library.status === 'loading') return <WorkoutSkeleton />;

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
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 className="text-sm font-semibold">{t('workout.routines')}</h2>
          <Btn size="sm" variant="primary" onClick={startNew}>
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
                onEdit={() => setView({ kind: 'edit', isNew: false, routine })}
                onDelete={() => void deleteRoutine(routine)}
              />
            ))}
          </ul>
        )}
      </section>

      <ExerciseLibrary library={library} onToast={onToast} />
    </div>
  );
}

function RoutineCard({
  routine,
  exercises,
  onEdit,
  onDelete,
}: {
  routine: Routine;
  exercises: Exercise[];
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

function ExerciseLibrary({ library, onToast }: { library: WorkoutLibrary; onToast: (message: string) => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const visible = library.exercises.filter((e) => !e.archivedAt);
  const hidden = library.exercises.filter((e) => e.archivedAt);

  async function remove(exercise: Exercise) {
    if (!window.confirm(t('confirm.removeExercise', { name: exercise.name }))) return;
    try {
      const result = await library.removeExercise(exercise.id);
      onToast(result === 'deleted' ? t('toast.exerciseRemoved') : t('toast.exerciseHidden'));
    } catch {
      onToast(t('workout.saveFailed'));
    }
  }

  async function restore(exercise: Exercise) {
    try {
      await library.restoreExercise(exercise.id);
      onToast(t('toast.exerciseRestored'));
    } catch {
      onToast(t('workout.saveFailed'));
    }
  }

  return (
    <section className="surface overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-zinc-900/[0.03] dark:hover:bg-white/[0.03]"
      >
        <span className="text-sm font-semibold">{t('exercises.title')}</span>
        <span className="flex items-center gap-3">
          <span className="text-xs text-zinc-500">{t('exercises.count', { count: visible.length })}</span>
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
        </span>
      </button>

      {open && (
        <div className="animate-fade-in border-t border-zinc-200/70 dark:border-white/5">
          {visible.length === 0 && hidden.length === 0 && (
            <p className="px-5 py-6 text-center text-sm text-zinc-500">{t('exercises.empty')}</p>
          )}
          <ul>
            {visible.map((exercise) => (
              <LibraryRow key={exercise.id} exercise={exercise} onAction={() => void remove(exercise)} />
            ))}
            {hidden.map((exercise) => (
              <LibraryRow key={exercise.id} exercise={exercise} hidden onAction={() => void restore(exercise)} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function LibraryRow({ exercise, hidden = false, onAction }: { exercise: Exercise; hidden?: boolean; onAction: () => void }) {
  const { t } = useT();
  const meta = exerciseMeta(exercise, t);
  return (
    <li className="group flex items-center gap-3 border-b border-zinc-200/70 px-5 py-2.5 last:border-b-0 dark:border-white/5">
      <div className={`min-w-0 flex-1 ${hidden ? 'opacity-50' : ''}`}>
        <p className="truncate text-sm font-medium">{exercise.name}</p>
        <p className="truncate text-xs text-zinc-500">
          {[meta, hidden ? t('exercises.hidden') : ''].filter(Boolean).join(' · ')}
        </p>
      </div>
      {hidden ? (
        <Btn size="sm" variant="ghost" onClick={onAction}>
          {t('exercises.restore')}
        </Btn>
      ) : (
        <button
          type="button"
          onClick={onAction}
          aria-label={t('exercises.remove')}
          title={t('exercises.remove')}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400 sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
          </svg>
        </button>
      )}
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
