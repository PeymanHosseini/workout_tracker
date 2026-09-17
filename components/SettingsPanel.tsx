import { useEffect, useRef } from 'react';
import { ALL_DAYS, LANGUAGES, THEMES } from '../lib/constants';
import { useT } from '../lib/i18n-context';
import type { ArchiveViewMode, Language, ThemeMode, WeekStartDay } from '../lib/types';

/* ---------- small building blocks ---------- */

function Icon({ name, className = 'h-4 w-4' }: { name: 'close' | 'sun' | 'moon' | 'monitor' | 'chevron' | 'logout'; className?: string }) {
  const paths: Record<typeof name, React.ReactNode> = {
    close: <path d="M6 6l12 12M18 6L6 18" />,
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
    moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
    monitor: (
      <>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </>
    ),
    chevron: <path d="M9 6l6 6-6 6" />,
    logout: <path d="M15 17l5-5-5-5M20 12H9M12 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7" />,
  };
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {paths[name]}
    </svg>
  );
}

/** A titled group of rows, iOS-settings style. */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-widest text-zinc-500">{title}</h3>
      <div className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
        {children}
      </div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** Row that behaves like a button, with a trailing chevron. */
function ActionRow({
  label,
  hint,
  danger,
  onClick,
  children,
}: {
  label: string;
  hint?: string;
  danger?: boolean;
  onClick?: () => void;
  children?: React.ReactNode;
}) {
  const content = (
    <>
      <div className="min-w-0 text-left">
        <p className={`text-sm font-medium ${danger ? 'text-red-600 dark:text-red-400' : ''}`}>{label}</p>
        {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
      </div>
      <Icon name="chevron" className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-600" />
      {children}
    </>
  );
  const className =
    'flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60';

  // A <label> lets the hidden file input sit inside the row.
  return onClick ? (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  ) : (
    <label className={className}>{content}</label>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string; icon?: React.ReactNode }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="inline-flex rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
            value === option.value
              ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-950 dark:text-zinc-100'
              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Select<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-3 pr-8 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/* ---------- the panel ---------- */

/**
 * Account & settings as a slide-over. It sits above whatever screen you were on, so closing it
 * (✕, the backdrop, or Escape) puts you straight back where you were.
 */
export function SettingsPanel({
  open,
  onClose,
  email,
  weekStartDay,
  archiveViewMode,
  theme,
  language,
  historyLength,
  backupAgeDays,
  onWeekStartChange,
  onArchiveViewModeChange,
  onThemeChange,
  onLanguageChange,
  onSignOut,
  onExport,
  onExportArchive,
  onImport,
  onResetWeek,
  onClearArchive,
}: {
  open: boolean;
  onClose: () => void;
  email?: string;
  weekStartDay: WeekStartDay;
  archiveViewMode: ArchiveViewMode;
  theme: ThemeMode;
  language: Language;
  historyLength: number;
  backupAgeDays: number | null;
  onWeekStartChange: (day: WeekStartDay) => void;
  onArchiveViewModeChange: (mode: ArchiveViewMode) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onLanguageChange: (language: Language) => void;
  onSignOut?: () => void;
  onExport: () => void;
  onExportArchive: () => void;
  onImport: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetWeek: () => void;
  onClearArchive: () => void;
}) {
  const { t } = useT();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  // Escape to close, lock page scroll, move focus in — and hand it back on close.
  useEffect(() => {
    const root = rootRef.current;
    // Closed: keep the panel out of the tab order and away from screen readers.
    root?.toggleAttribute('inert', !open);
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  const backupHint =
    backupAgeDays === null
      ? t('settings.noBackup')
      : backupAgeDays === 0
        ? t('settings.lastBackupToday')
        : t('settings.lastBackupDays', { days: backupAgeDays });

  // Run an action and get the panel out of the way (the toast then confirms it).
  const andClose = (action: () => void) => () => {
    action();
    onClose();
  };

  return (
    <div
      ref={rootRef}
      className={`fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      aria-hidden={!open}
    >
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-zinc-950/40 backdrop-blur-sm transition-opacity duration-200 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <aside
        className={`absolute inset-y-0 right-0 flex w-full flex-col bg-zinc-50 shadow-2xl transition-transform duration-300 ease-out dark:bg-zinc-950 sm:max-w-md sm:rounded-l-3xl sm:border-l sm:border-zinc-200 sm:dark:border-zinc-800 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <header className="flex items-center justify-between px-5 pb-2 pt-5">
          <h2 id="settings-title" className="text-lg font-bold">
            {t('settings.title')}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t('settings.close')}
            className="rounded-full p-2 text-zinc-500 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Icon name="close" className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 pb-8 pt-2">
          {email && (
            <div className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-500 text-base font-semibold uppercase text-white">
                {email[0]}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{email}</p>
                <p className="text-xs text-zinc-500">{t('settings.signedIn')}</p>
              </div>
            </div>
          )}

          <Group title={t('settings.preferences')}>
            <Row label={t('settings.appearance')}>
              <Segmented
                value={theme}
                onChange={onThemeChange}
                options={THEMES.map((mode) => ({
                  value: mode,
                  label:
                    mode === 'system'
                      ? t('settings.themeSystem')
                      : mode === 'light'
                        ? t('settings.themeLight')
                        : t('settings.themeDark'),
                  icon: (
                    <Icon
                      name={mode === 'system' ? 'monitor' : mode === 'light' ? 'sun' : 'moon'}
                      className="h-3.5 w-3.5"
                    />
                  ),
                }))}
              />
            </Row>
            <Row label={t('settings.language')}>
              <Select
                label={t('settings.language')}
                value={language}
                onChange={onLanguageChange}
                options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
              />
            </Row>
            <Row label={t('settings.week')} hint={t('settings.weekHint')}>
              <Select
                label={t('settings.week')}
                value={weekStartDay}
                onChange={onWeekStartChange}
                options={ALL_DAYS.map((day) => ({ value: day, label: t(`day.${day}`) }))}
              />
            </Row>
            <Row label={t('settings.archiveView')}>
              <Segmented
                value={archiveViewMode}
                onChange={onArchiveViewModeChange}
                options={[
                  { value: 'weekly', label: t('settings.weekly') },
                  { value: 'monthly', label: t('settings.monthly') },
                ]}
              />
            </Row>
          </Group>

          <Group title={t('settings.data')}>
            <ActionRow label={t('settings.export')} hint={backupHint} onClick={andClose(onExport)} />
            <ActionRow label={t('archive.export')} onClick={andClose(onExportArchive)} />
            <ActionRow label={t('settings.import')}>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  onImport(e);
                  onClose();
                }}
              />
            </ActionRow>
          </Group>

          <Group title={t('settings.danger')}>
            <ActionRow label={t('settings.resetWeek')} hint={t('settings.dangerHint')} danger onClick={onResetWeek} />
            {historyLength > 0 && (
              <ActionRow label={t('settings.clearArchive')} danger onClick={onClearArchive} />
            )}
          </Group>
        </div>

        {onSignOut && (
          <footer className="border-t border-zinc-200 px-5 py-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            >
              <Icon name="logout" />
              {t('nav.signOut')}
            </button>
          </footer>
        )}
      </aside>
    </div>
  );
}
