import { useMemo, useState } from 'react';
import { cleanName, formatRest, moveItem, newId } from '../lib/calc';
import { NAME_MAX, NOTES_MAX, REST_OPTIONS, TARGET_SETS } from '../lib/constants';
import { useT } from '../lib/i18n-context';
import type { Exercise, Routine, RoutineExercise } from '../lib/types';
import type { WorkoutLibrary } from '../lib/use-workout-library';
import { Dropdown } from './Dropdown';
import { ExercisePicker } from './ExercisePicker';
import { exerciseMeta } from './exercise-labels';
import { Btn } from './ui';

/**
 * Edit one routine as a draft; nothing is written until Save, and Save writes the routine and
 * its exercise list together.
 */
export function RoutineEditor({
  initial,
  isNew,
  library,
  onDone,
  onToast,
}: {
  initial: Routine;
  isNew: boolean;
  library: WorkoutLibrary;
  onDone: () => void;
  onToast: (message: string) => void;
}) {
  const { t } = useT();
  const [draft, setDraft] = useState<Routine>(initial);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState(false);

  const byId = useMemo(() => new Map(library.exercises.map((e) => [e.id, e])), [library.exercises]);
  const inRoutine = useMemo(() => new Set(draft.exercises.map((e) => e.exerciseId)), [draft.exercises]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  function patchExercise(index: number, patch: Partial<RoutineExercise>) {
    setDraft((prev) => ({
      ...prev,
      exercises: prev.exercises.map((e, i) => (i === index ? { ...e, ...patch } : e)),
    }));
  }

  function addExercises(ids: string[]) {
    setDraft((prev) => ({
      ...prev,
      exercises: [
        ...prev.exercises,
        ...ids.map((exerciseId) => ({
          id: newId(),
          exerciseId,
          targetSets: TARGET_SETS.initial,
          restSeconds: null,
          notes: '',
        })),
      ],
    }));
    setPickerOpen(false);
  }

  function cancel() {
    if (dirty && !window.confirm(t('routine.discard'))) return;
    onDone();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const name = cleanName(draft.name);
    if (!name) {
      setNameError(true);
      return;
    }
    setSaving(true);
    try {
      await library.saveRoutine({ ...draft, name, notes: draft.notes.trim() });
      onToast(t('toast.routineSaved'));
      onDone();
    } catch {
      onToast(t('workout.saveFailed'));
      setSaving(false);
    }
  }

  const restOptions = REST_OPTIONS.map((seconds) => {
    if (seconds === null) return { value: 'off', label: t('routine.restOff') };
    const { value, unit } = formatRest(seconds);
    return { value: String(seconds), label: t(unit === 's' ? 'rest.s' : 'rest.min', { n: value }) };
  });

  return (
    <form onSubmit={save} className="mx-auto w-full max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">{isNew ? t('routine.new') : t('routine.edit')}</h1>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={cancel} disabled={saving}>
            {t('routine.cancel')}
          </Btn>
          <Btn type="submit" variant="primary" disabled={saving || (!dirty && !isNew)}>
            {saving ? t('routine.saving') : t('routine.save')}
          </Btn>
        </div>
      </div>

      <section className="surface space-y-4 p-5">
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
            {t('routine.name')}
          </span>
          <input
            type="text"
            value={draft.name}
            maxLength={NAME_MAX}
            autoFocus={isNew}
            placeholder={t('routine.namePlaceholder')}
            aria-invalid={nameError || undefined}
            onChange={(e) => {
              setNameError(false);
              setDraft((prev) => ({ ...prev, name: e.target.value }));
            }}
            className={`field w-full rounded-xl border px-3.5 py-2.5 text-base font-semibold outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 ${
              nameError ? '!border-rose-400 dark:!border-rose-500/70' : ''
            }`}
          />
          {nameError && <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">{t('routine.nameRequired')}</span>}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
            {t('routine.notes')}
          </span>
          <textarea
            value={draft.notes}
            maxLength={NOTES_MAX}
            rows={2}
            placeholder={t('routine.notesPlaceholder')}
            onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
            className="field w-full resize-y rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </label>
      </section>

      <section className="space-y-3">
        <h2 className="px-1 text-sm font-semibold">{t('routine.exercises')}</h2>

        {draft.exercises.length === 0 && (
          <p className="surface px-5 py-8 text-center text-sm text-zinc-500">{t('routine.noExercises')}</p>
        )}

        <ol className="space-y-2">
          {draft.exercises.map((item, index) => (
            <ExerciseRow
              key={item.id}
              item={item}
              index={index}
              count={draft.exercises.length}
              exercise={byId.get(item.exerciseId)}
              restOptions={restOptions}
              onPatch={(patch) => patchExercise(index, patch)}
              onMove={(to) => setDraft((prev) => ({ ...prev, exercises: moveItem(prev.exercises, index, to) }))}
              onRemove={() =>
                setDraft((prev) => ({ ...prev, exercises: prev.exercises.filter((_, i) => i !== index) }))
              }
            />
          ))}
        </ol>

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 py-3.5 text-sm font-medium text-blue-600 transition-colors hover:border-blue-400 hover:bg-blue-50/60 dark:border-zinc-700 dark:text-blue-400 dark:hover:border-blue-500/60 dark:hover:bg-blue-500/10"
        >
          <span aria-hidden className="text-lg leading-none">+</span>
          {t('routine.addExercise')}
        </button>
      </section>

      <ExercisePicker
        open={pickerOpen}
        exercises={library.exercises}
        alreadyInRoutine={inRoutine}
        onCreate={library.createExercise}
        onRestore={library.restoreExercise}
        onAdd={addExercises}
        onClose={() => setPickerOpen(false)}
        onError={() => onToast(t('workout.saveFailed'))}
      />
    </form>
  );
}

function ExerciseRow({
  item,
  index,
  count,
  exercise,
  restOptions,
  onPatch,
  onMove,
  onRemove,
}: {
  item: RoutineExercise;
  index: number;
  count: number;
  exercise: Exercise | undefined;
  restOptions: Array<{ value: string; label: string }>;
  onPatch: (patch: Partial<RoutineExercise>) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const { t } = useT();
  const meta = exercise ? exerciseMeta(exercise, t) : '';
  const setSets = (n: number) => onPatch({ targetSets: Math.min(TARGET_SETS.max, Math.max(TARGET_SETS.min, n)) });

  return (
    <li className="surface animate-fade-up p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-200/70 text-xs font-semibold tabular-nums text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`truncate text-sm font-semibold ${exercise ? '' : 'italic text-zinc-500'}`}>
            {exercise?.name ?? t('routine.missingExercise')}
          </p>
          {meta && <p className="truncate text-xs text-zinc-500">{meta}</p>}
        </div>
        <div className="flex shrink-0 items-center">
          <IconButton label={t('routine.moveUp')} disabled={index === 0} onClick={() => onMove(index - 1)} path="M18 15l-6-6-6 6" />
          <IconButton label={t('routine.moveDown')} disabled={index === count - 1} onClick={() => onMove(index + 1)} path="M6 9l6 6 6-6" />
          <IconButton label={t('routine.remove')} danger onClick={onRemove} path="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 pl-9">
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500">{t('routine.sets')}</span>
          <div className="track flex items-center rounded-full p-0.5">
            <StepButton label="−" disabled={item.targetSets <= TARGET_SETS.min} onClick={() => setSets(item.targetSets - 1)} />
            <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
              {item.targetSets}
            </span>
            <StepButton label="+" disabled={item.targetSets >= TARGET_SETS.max} onClick={() => setSets(item.targetSets + 1)} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500">{t('routine.rest')}</span>
          <Dropdown
            label={t('routine.rest')}
            value={item.restSeconds === null ? 'off' : String(item.restSeconds)}
            options={restOptions}
            onChange={(value) => onPatch({ restSeconds: value === 'off' ? null : Number(value) })}
          />
        </div>
      </div>
    </li>
  );
}

function StepButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex h-7 w-7 items-center justify-center rounded-full text-base font-medium text-zinc-600 transition hover:bg-white active:scale-90 disabled:opacity-30 disabled:hover:bg-transparent dark:text-zinc-300 dark:hover:bg-zinc-950"
    >
      {label}
    </button>
  );
}

function IconButton({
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
