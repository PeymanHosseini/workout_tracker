import { useEffect, useRef } from 'react';
import { ALL_DAYS, LANGUAGES, THEMES } from '../lib/constants';
import { useT } from '../lib/i18n-context';
import { Dropdown } from './Dropdown';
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
      <div className="surface divide-y divide-zinc-200/80 overflow-hidden dark:divide-zinc-800/80">
        {children}
      </div>
    </section>
  );
}

function Row({ label, hint, children }: { label: React.ReactNode; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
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
  compactOnPhone = false,
}: {
  value: T;
  options: Array<{ value: T; label: string; icon?: React.ReactNode }>;
  onChange: (value: T) => void;
  /** On phone widths show only the icons (labels stay for screen readers). */
  compactOnPhone?: boolean;
}) {
  return (
    <div className="track inline-flex rounded-xl p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
            value === option.value
              ? 'thumb text-zinc-900 dark:text-zinc-100'
              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          {option.icon}
          <span className={compactOnPhone && option.icon ? 'sr-only sm:not-sr-only' : undefined}>{option.label}</span>
        </button>
      ))}
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 rounded-full transition-colors duration-300 ease-sheet ${
        checked ? 'bg-gradient-to-r from-blue-500 to-violet-500' : 'bg-zinc-300 dark:bg-zinc-700'
      }`}
    >
      <span
        aria-hidden
        className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-transform duration-300 ease-sheet ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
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
  glass,
  onGlassChange,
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
  glass: boolean;
  onGlassChange: (on: boolean) => void;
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
    const previousPadding = document.body.style.paddingRight;
    // Hiding the scrollbar would otherwise shift the whole page sideways as the panel opens.
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPadding;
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
        className={`sheet-backdrop absolute inset-0 bg-zinc-950/30 transition-opacity duration-500 ease-sheet dark:bg-black/55 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <aside
        className={`sheet absolute inset-y-0 right-0 flex w-[calc(100%-2.5rem)] flex-col rounded-l-3xl border-l border-zinc-200 shadow-2xl will-change-transform transition-transform duration-500 ease-sheet dark:border-zinc-800 sm:w-full sm:max-w-md ${
          open ? 'translate-x-0' : 'translate-x-[calc(100%+2rem)]'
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

        <div
          key={open ? 'open' : 'closed'}
          className={`flex-1 space-y-6 overflow-y-auto px-5 pb-8 pt-2 ${
            open
              ? '[&>*]:animate-fade-up [&>*:nth-child(2)]:[animation-delay:60ms] [&>*:nth-child(3)]:[animation-delay:120ms] [&>*:nth-child(4)]:[animation-delay:180ms]'
              : ''
          }`}
        >
          {email && (
            <div className="flex items-center gap-3 surface p-4">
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
                compactOnPhone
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
            <Row
              label={
                <span className="inline-flex items-center gap-2">
                  {t('settings.glass')}
                  <span className="rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                    {t('settings.preview')}
                  </span>
                </span>
              }
              hint={t('settings.glassHint')}
            >
              <Switch checked={glass} onChange={onGlassChange} label={t('settings.glass')} />
            </Row>
            <Row label={t('settings.language')}>
              <Dropdown
                label={t('settings.language')}
                value={language}
                onChange={onLanguageChange}
                options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
              />
            </Row>
            <Row label={t('settings.week')} hint={t('settings.weekHint')}>
              <Dropdown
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
