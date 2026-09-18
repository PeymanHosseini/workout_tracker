import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SET_KINDS } from '../lib/constants';
import { useT } from '../lib/i18n-context';
import type { SetKind } from '../lib/types';

/**
 * The button at the head of a set row: its label (1, 2, W…) and, on tap, what kind of set it is
 * plus a way to remove it. Portalled to <body>, like the other menus, because the page it opens
 * from sits inside the transformed `.app-page`.
 */
export function SetMenu({
  label,
  kind,
  onKind,
  onRemove,
}: {
  label: string;
  kind: SetKind;
  onKind: (kind: SetKind) => void;
  onRemove: () => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const place = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const height = 220;
    // Flip above the row when there isn't room below.
    const below = window.innerHeight - rect.bottom;
    setAt({
      top: below < height ? Math.max(8, rect.top - height) : rect.bottom + 6,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 188)),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    menuRef.current?.focus();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const target = e.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    /*
     * Follow the button rather than closing: opening one focuses it, which can scroll the row
     * into view — closing on that would make the menu impossible to open near the fold.
     */
    let frame = 0;
    const follow = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', follow);
    window.addEventListener('scroll', follow, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', follow);
      window.removeEventListener('scroll', follow, true);
    };
  }, [open, place]);

  const tone =
    kind === 'warmup'
      ? 'text-amber-600 dark:text-amber-400'
      : kind === 'drop'
        ? 'text-violet-600 dark:text-violet-400'
        : kind === 'failure'
          ? 'text-rose-600 dark:text-rose-400'
          : 'text-zinc-600 dark:text-zinc-300';

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('log.setOptions', { set: label })}
        className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition hover:bg-zinc-900/5 active:scale-90 dark:hover:bg-white/10 ${tone}`}
      >
        {label}
      </button>

      {open &&
        at &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            tabIndex={-1}
            style={{ top: at.top, left: at.left }}
            className="popover fixed z-[70] w-[11.5rem] animate-dropdown rounded-xl border p-1 shadow-xl outline-none"
          >
            {SET_KINDS.map((option) => (
              <button
                key={option}
                type="button"
                role="menuitemradio"
                aria-checked={option === kind}
                onClick={() => {
                  onKind(option);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
                  option === kind ? 'font-medium text-blue-600 dark:text-blue-400' : 'text-zinc-700 dark:text-zinc-200'
                }`}
              >
                {t(`setKind.${option}`)}
                {option === kind && (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden>
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </button>
            ))}
            <div className="my-1 h-px bg-zinc-200 dark:bg-zinc-700" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onRemove();
                setOpen(false);
              }}
              className="w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
            >
              {t('log.removeSet')}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
