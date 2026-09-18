import { useEffect, useRef, useState } from 'react';
import { NOTES_MAX } from '../lib/constants';
import { useT } from '../lib/i18n-context';

/**
 * A note on one exercise ("belt from set 3", "left elbow"). Out of the way until there's
 * something to say: a small link when empty, the note itself once written, editable on tap.
 */
export function ExerciseNote({ value, onChange }: { value: string; onChange: (note: string) => void }) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!editing) return;
    const el = ref.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);

  if (editing) {
    return (
      <textarea
        ref={ref}
        value={value}
        rows={2}
        maxLength={NOTES_MAX}
        placeholder={t('log.notePlaceholder')}
        aria-label={t('log.note')}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setEditing(false);
        }}
        className="field mt-3 w-full resize-y rounded-xl border px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
      />
    );
  }

  if (!value.trim()) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="mt-3 text-xs font-medium text-zinc-500 transition-colors hover:text-blue-600 dark:hover:text-blue-400"
      >
        + {t('log.note')}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="mt-3 block w-full rounded-xl bg-amber-500/10 px-3 py-2 text-left text-sm text-amber-900 transition-colors hover:bg-amber-500/15 dark:text-amber-200"
    >
      {value}
    </button>
  );
}
