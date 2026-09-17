import { ALL_DAYS, LANGUAGES, THEMES } from '../lib/constants';
import { useT } from '../lib/i18n-context';
import type { ArchiveViewMode, Language, ThemeMode, WeekStartDay } from '../lib/types';
import { Btn } from './ui';

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Choice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
            value === option.value
              ? 'border-blue-600 bg-blue-600 text-white'
              : 'border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsTab({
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

  return (
    <>
      <div>
        <h1 className="text-xl font-bold">{t('settings.title')}</h1>
        <p className="mt-0.5 text-sm text-zinc-500">{t('settings.subtitle')}</p>
      </div>

      {email && (
        <Section title={t('settings.account')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-zinc-800 dark:text-zinc-200">{email}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-600">{t('settings.signedIn')}</p>
            </div>
            {onSignOut && (
              <Btn size="sm" onClick={onSignOut}>
                {t('nav.signOut')}
              </Btn>
            )}
          </div>
        </Section>
      )}

      <Section title={t('settings.appearance')} hint={t('settings.appearanceHint')}>
        <Choice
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
          }))}
        />
      </Section>

      <Section title={t('settings.language')} hint={t('settings.languageHint')}>
        <Choice value={language} onChange={onLanguageChange} options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))} />
      </Section>

      <Section title={t('settings.week')} hint={t('settings.weekHint')}>
        <Choice
          value={weekStartDay}
          onChange={onWeekStartChange}
          options={ALL_DAYS.map((day) => ({ value: day, label: t(`day.${day}`) }))}
        />
      </Section>

      <Section title={t('settings.archiveView')} hint={t('settings.archiveViewHint')}>
        <Choice
          value={archiveViewMode}
          onChange={onArchiveViewModeChange}
          options={[
            { value: 'weekly', label: t('settings.weekly') },
            { value: 'monthly', label: t('settings.monthly') },
          ]}
        />
      </Section>

      <Section
        title={t('settings.data')}
        hint={
          backupAgeDays === null
            ? t('settings.noBackup')
            : backupAgeDays === 0
              ? t('settings.lastBackupToday')
              : t('settings.lastBackupDays', { days: backupAgeDays })
        }
      >
        <div className="flex flex-wrap gap-2">
          <Btn size="sm" onClick={onExport}>
            {t('settings.export')}
          </Btn>
          <Btn size="sm" onClick={onExportArchive}>
            {t('archive.export')}
          </Btn>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-900 dark:text-zinc-100 transition-colors hover:bg-zinc-200 dark:hover:bg-zinc-700">
            {t('settings.import')}
            <input type="file" accept=".json,application/json" className="hidden" onChange={onImport} />
          </label>
        </div>
      </Section>

      <Section title={t('settings.danger')} hint={t('settings.dangerHint')}>
        <div className="flex flex-wrap gap-2">
          <Btn size="sm" variant="danger" onClick={onResetWeek}>
            {t('settings.resetWeek')}
          </Btn>
          {historyLength > 0 && (
            <Btn size="sm" variant="danger" onClick={onClearArchive}>
              {t('settings.clearArchive')}
            </Btn>
          )}
        </div>
      </Section>
    </>
  );
}
