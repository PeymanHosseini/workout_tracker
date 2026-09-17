import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { catalogSuggestions, cleanName, findExerciseByName, searchExercises } from '../lib/calc';
import { POPULAR_CATALOG_IDS } from '../lib/exercise-catalog';
import { EQUIPMENT, MUSCLE_GROUPS, NAME_MAX, type Equipment, type MuscleGroup } from '../lib/constants';
import { useT } from '../lib/i18n-context';
import type { Exercise } from '../lib/types';
import type { NewExercise } from '../lib/workout-store';
import { Dropdown } from './Dropdown';
import { Btn } from './ui';
import { exerciseMeta } from './exercise-labels';
import { ExerciseThumb, useCatalog } from './ExerciseThumb';

/**
 * Choose exercises to add to a routine. Tapping toggles a selection (kept in tap order), and
 * "Add N" hands them back — so a whole routine can be put together in one visit.
 *
 * Suggestions and newly typed names are created in the library as soon as they're tapped, so
 * the selection only ever holds real exercise ids.
 *
 * Portalled to <body>: the page it opens from sits inside the transformed `.app-page`, which
 * would otherwise capture `position: fixed`.
 */
export function ExercisePicker({
  open,
  exercises,
  alreadyInRoutine,
  onCreate,
  onRestore,
  onAdd,
  onClose,
  onError,
}: {
  open: boolean;
  exercises: Exercise[];
  alreadyInRoutine: Set<string>;
  onCreate: (input: NewExercise) => Promise<Exercise>;
  onRestore: (id: string) => Promise<void>;
  onAdd: (exerciseIds: string[]) => void;
  onClose: () => void;
  onError: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!open || !mounted) return null;
  return createPortal(
    <PickerDialog
      exercises={exercises}
      alreadyInRoutine={alreadyInRoutine}
      onCreate={onCreate}
      onRestore={onRestore}
      onAdd={onAdd}
      onClose={onClose}
      onError={onError}
    />,
    document.body,
  );
}

function PickerDialog({
  exercises,
  alreadyInRoutine,
  onCreate,
  onRestore,
  onAdd,
  onClose,
  onError,
}: Omit<Parameters<typeof ExercisePicker>[0], 'open'>) {
  const { t } = useT();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [draft, setDraft] = useState<{ muscleGroup: MuscleGroup | ''; equipment: Equipment | '' } | null>(null);
  const [busy, setBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Escape closes, the page behind stops scrolling, focus starts in the search box.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    searchRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  const mine = useMemo(() => searchExercises(exercises, query), [exercises, query]);
  const catalog = useCatalog();
  const suggestions = useMemo(
    () => (catalog ? catalogSuggestions(catalog, exercises, query, POPULAR_CATALOG_IDS) : []),
    [catalog, exercises, query],
  );
  const typedName = cleanName(query);
  const existing = typedName ? findExerciseByName(exercises, typedName) : undefined;
  // Offer to create only a genuinely new name; a hidden match is brought back instead.
  const canCreate = typedName !== '' && (!existing || existing.archivedAt !== null);

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function run(action: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    try {
      const id = await action();
      setSelected((prev) => (prev.includes(id) ? prev : [...prev, id]));
      return true;
    } catch {
      onError();
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function createTyped() {
    const done = await run(async () => {
      if (existing?.archivedAt) {
        await onRestore(existing.id);
        return existing.id;
      }
      const created = await onCreate({
        name: typedName,
        muscleGroup: draft?.muscleGroup || null,
        equipment: draft?.equipment || null,
        catalogId: null,
      });
      return created.id;
    });
    if (done) {
      setDraft(null);
      setQuery('');
      searchRef.current?.focus();
    }
  }

  const muscleOptions = [
    { value: '' as const, label: t('picker.none') },
    ...MUSCLE_GROUPS.map((m) => ({ value: m, label: t(`muscle.${m}`) })),
  ];
  const equipmentOptions = [
    { value: '' as const, label: t('picker.none') },
    ...EQUIPMENT.map((e) => ({ value: e, label: t(`equipment.${e}`) })),
  ];

  const hasMatches = mine.length > 0 || suggestions.length > 0;
  // Above the results when nothing matches; below them while the name is still being typed.
  const createBlock = canCreate && (
    <div className="my-1 rounded-xl border border-dashed border-zinc-300 p-2 dark:border-zinc-700">
      {draft === null ? (
        <button
          type="button"
          onClick={() => (existing ? void createTyped() : setDraft({ muscleGroup: '', equipment: '' }))}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
        >
          <span aria-hidden className="text-lg leading-none">+</span>
          {existing ? t('exercises.restore') + ` · ${existing.name}` : t('picker.create', { name: typedName })}
        </button>
      ) : (
        <div className="space-y-3 p-2">
          <p className="text-sm font-semibold">{typedName}</p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-zinc-500">{t('picker.muscle')}</span>
            <Dropdown
              label={t('picker.muscle')}
              value={draft.muscleGroup}
              options={muscleOptions}
              onChange={(muscleGroup) => setDraft({ ...draft, muscleGroup })}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-zinc-500">{t('picker.equipment')}</span>
            <Dropdown
              label={t('picker.equipment')}
              value={draft.equipment}
              options={equipmentOptions}
              onChange={(equipment) => setDraft({ ...draft, equipment })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Btn size="sm" variant="ghost" onClick={() => setDraft(null)}>
              {t('picker.back')}
            </Btn>
            <Btn size="sm" variant="primary" disabled={busy} onClick={() => void createTyped()}>
              {t('picker.createAction')}
            </Btn>
          </div>
        </div>
      )}
    </div>
  );

  const sectionTitle = 'px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-widest text-zinc-500';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="picker-title">
      <div onClick={onClose} className="sheet-backdrop absolute inset-0 animate-[fade-in_200ms_both] bg-zinc-950/30 dark:bg-black/55" />

      <div className="sheet relative flex h-[88dvh] w-full animate-fade-up flex-col overflow-hidden rounded-t-3xl border border-zinc-200 shadow-2xl dark:border-zinc-800 sm:h-[min(40rem,85dvh)] sm:max-w-lg sm:rounded-3xl">
        <header className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
          <h2 id="picker-title" className="text-lg font-bold">
            {t('picker.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('picker.close')}
            className="rounded-full p-2 text-zinc-500 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <div className="relative px-5 pb-2">
          {/* The placeholder hides on focus (globals.css), so the icon is what marks this as search. */}
          <svg className="pointer-events-none absolute left-8 top-3 h-4 w-4 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            ref={searchRef}
            type="search"
            value={query}
            maxLength={NAME_MAX}
            onChange={(e) => {
              setQuery(e.target.value);
              setDraft(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canCreate && !hasMatches) {
                e.preventDefault();
                setDraft({ muscleGroup: '', equipment: '' });
              }
            }}
            placeholder={t('picker.search')}
            aria-label={t('picker.search')}
            className="field w-full rounded-xl border py-2.5 pl-9 pr-3.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-4">
          {!hasMatches && createBlock}

          {mine.length > 0 && (
            <>
              <h3 className={sectionTitle}>{t('picker.yours')}</h3>
              <ul>
                {mine.map((exercise) => (
                  <PickerRow
                    key={exercise.id}
                    thumb={<ExerciseThumb name={exercise.name} catalogId={exercise.catalogId} catalog={catalog} />}
                    name={exercise.name}
                    meta={exerciseMeta(exercise, t)}
                    selectedAt={selected.indexOf(exercise.id)}
                    inRoutine={alreadyInRoutine.has(exercise.id)}
                    onClick={() => toggle(exercise.id)}
                  />
                ))}
              </ul>
            </>
          )}

          {suggestions.length > 0 && (
            <>
              <h3 className={sectionTitle}>{query.trim() ? t('picker.library') : t('picker.popular')}</h3>
              <ul>
                {suggestions.map((s) => (
                  <PickerRow
                    key={s.id}
                    thumb={<ExerciseThumb name={s.name} catalogId={s.id} />}
                    name={s.name}
                    meta={exerciseMeta(s, t)}
                    selectedAt={-1}
                    disabled={busy}
                    onClick={() =>
                      void run(async () =>
                        (await onCreate({ name: s.name, muscleGroup: s.muscleGroup, equipment: s.equipment, catalogId: s.id })).id,
                      )
                    }
                  />
                ))}
              </ul>
            </>
          )}

          {hasMatches && createBlock}

          {!catalog && <p className="px-2 py-4 text-center text-xs text-zinc-500">{t('history.loading')}</p>}

          {!hasMatches && !canCreate && (
            <p className="px-2 py-10 text-center text-sm text-zinc-500">{t('picker.noMatch')}</p>
          )}
        </div>

        <footer className="border-t border-zinc-200/80 px-5 py-3 dark:border-white/5">
          <Btn
            variant="primary"
            className="w-full justify-center"
            disabled={selected.length === 0}
            onClick={() => onAdd(selected)}
          >
            {selected.length ? t('picker.addCount', { count: selected.length }) : t('routine.addExercise')}
          </Btn>
        </footer>
      </div>
    </div>
  );
}

function PickerRow({
  thumb,
  name,
  meta,
  selectedAt,
  inRoutine = false,
  disabled = false,
  onClick,
}: {
  thumb: React.ReactNode;
  name: string;
  meta: string;
  /** Position in the selection, or -1. */
  selectedAt: number;
  inRoutine?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const { t } = useT();
  const isSelected = selectedAt >= 0;
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={isSelected}
        className={`flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors disabled:opacity-50 ${
          isSelected ? 'bg-blue-50 dark:bg-blue-500/10' : 'hover:bg-zinc-900/[0.04] dark:hover:bg-white/[0.04]'
        }`}
      >
        {thumb}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{name}</span>
          {meta && <span className="block truncate text-xs text-zinc-500">{meta}</span>}
        </span>
        {inRoutine && (
          <span className="shrink-0 rounded-full bg-zinc-200/70 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
            {t('picker.inRoutine')}
          </span>
        )}
        <span
          aria-hidden
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
            isSelected
              ? 'bg-blue-600 text-white'
              : 'border border-zinc-300 text-zinc-400 dark:border-zinc-700 dark:text-zinc-500'
          }`}
        >
          {isSelected ? selectedAt + 1 : '+'}
        </span>
      </button>
    </li>
  );
}
