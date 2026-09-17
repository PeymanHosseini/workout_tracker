import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { resolveCatalogId } from '../lib/calc';
import { exerciseImage, loadCatalog, type CatalogExercise } from '../lib/exercise-catalog';
import { useT } from '../lib/i18n-context';

/** The catalogue, once loaded (null until then, or if it can't load). */
export function useCatalog(): CatalogExercise[] | null {
  const [catalog, setCatalog] = useState<CatalogExercise[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadCatalog()
      .then((rows) => !cancelled && setCatalog(rows))
      .catch(() => {
        // Pictures are decoration; without the catalogue exercises show their initial.
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return catalog;
}

const sizes = { sm: 'h-9 w-9 rounded-lg text-sm', md: 'h-12 w-12 rounded-xl text-base' };

/**
 * An exercise's picture (the start position), or its initial when there's none. With
 * `zoomable`, tapping opens both frames large — start and end of the movement.
 */
export function ExerciseThumb({
  name,
  catalogId,
  catalog,
  size = 'sm',
  zoomable = false,
}: {
  name: string;
  catalogId: string | null;
  /** Lets a custom exercise named like a catalogue entry still get its picture. */
  catalog?: CatalogExercise[] | null;
  size?: keyof typeof sizes;
  zoomable?: boolean;
}) {
  const { t } = useT();
  const id = resolveCatalogId({ name, catalogId }, catalog ?? null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const box = `${sizes[size]} relative shrink-0 overflow-hidden bg-zinc-200/70 dark:bg-zinc-800`;

  if (!id || failed) {
    return (
      <span aria-hidden className={`${box} flex items-center justify-center font-semibold uppercase text-zinc-500`}>
        {name.trim().charAt(0) || '?'}
      </span>
    );
  }

  const image = (
    // The photos have white backgrounds; a plain <img> keeps them off Next's image optimiser.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={exerciseImage(id)}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover"
    />
  );

  if (!zoomable) return <span className={box}>{image}</span>;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('exercise.showPictures', { name })}
        className={`${box} transition active:scale-95`}
      >
        {image}
      </button>
      {open && <PictureViewer name={name} catalogId={id} onClose={() => setOpen(false)} />}
    </>
  );
}

function PictureViewer({ name, catalogId, onClose }: { name: string; catalogId: string; onClose: () => void }) {
  const { t } = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Portalled: the caller sits inside the transformed `.app-page`.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={name}>
      <div onClick={onClose} className="sheet-backdrop absolute inset-0 animate-[fade-in_200ms_both] bg-zinc-950/60" />
      <div className="sheet relative w-full max-w-lg animate-fade-up overflow-hidden rounded-3xl shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
          <h2 className="truncate font-semibold">{name}</h2>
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
        </div>
        <div className="grid grid-cols-2 gap-2 px-4 pb-3">
          {([0, 1] as const).map((frame) => (
            <figure key={frame} className="overflow-hidden rounded-2xl bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={exerciseImage(catalogId, frame)} alt="" className="aspect-square w-full object-cover" />
              <figcaption className="py-1.5 text-center text-xs font-medium text-zinc-500">
                {t(frame === 0 ? 'exercise.start' : 'exercise.end')}
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="px-5 pb-4 text-center text-[11px] text-zinc-500">{t('exercise.credit')}</p>
      </div>
    </div>,
    document.body,
  );
}
