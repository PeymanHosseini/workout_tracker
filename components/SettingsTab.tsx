import { ALL_DAYS, THEMES } from '../lib/constants';
import type { ArchiveViewMode, ThemeMode, WeekStartDay } from '../lib/types';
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
  historyLength,
  backupAgeDays,
  onWeekStartChange,
  onArchiveViewModeChange,
  onThemeChange,
  onSignOut,
  onExport,
  onImport,
  onResetWeek,
  onClearArchive,
}: {
  email?: string;
  weekStartDay: WeekStartDay;
  archiveViewMode: ArchiveViewMode;
  theme: ThemeMode;
  historyLength: number;
  backupAgeDays: number | null;
  onWeekStartChange: (day: WeekStartDay) => void;
  onArchiveViewModeChange: (mode: ArchiveViewMode) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onSignOut?: () => void;
  onExport: () => void;
  onImport: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetWeek: () => void;
  onClearArchive: () => void;
}) {
  return (
    <>
      <div>
        <h1 className="text-xl font-bold">Settings</h1>
        <p className="mt-0.5 text-sm text-zinc-500">Preferences are saved to your account.</p>
      </div>

      {email && (
        <Section title="Account">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-zinc-800 dark:text-zinc-200">{email}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-600">Signed in</p>
            </div>
            {onSignOut && (
              <Btn size="sm" onClick={onSignOut}>
                Sign out
              </Btn>
            )}
          </div>
        </Section>
      )}

      <Section title="Appearance" hint="System follows your device setting.">
        <Choice
          value={theme}
          onChange={onThemeChange}
          options={THEMES.map((mode) => ({
            value: mode,
            label: mode === 'system' ? 'System' : mode === 'light' ? 'Light' : 'Dark',
          }))}
        />
      </Section>

      <Section title="Week" hint="Which day your tracking week begins on.">
        <Choice
          value={weekStartDay}
          onChange={onWeekStartChange}
          options={ALL_DAYS.map((day) => ({ value: day, label: day }))}
        />
      </Section>

      <Section title="Archive view" hint="How the archive opens by default.">
        <Choice
          value={archiveViewMode}
          onChange={onArchiveViewModeChange}
          options={[
            { value: 'weekly', label: 'Weekly' },
            { value: 'monthly', label: 'Monthly' },
          ]}
        />
      </Section>

      <Section
        title="Data"
        hint={
          backupAgeDays === null
            ? 'No backup taken yet.'
            : `Last backup ${backupAgeDays === 0 ? 'today' : `${backupAgeDays} days ago`}.`
        }
      >
        <div className="flex flex-wrap gap-2">
          <Btn size="sm" onClick={onExport}>
            Export all data
          </Btn>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-900 dark:text-zinc-100 transition-colors hover:bg-zinc-200 dark:hover:bg-zinc-700">
            Import backup
            <input type="file" accept=".json,application/json" className="hidden" onChange={onImport} />
          </label>
        </div>
      </Section>

      <Section title="Danger zone" hint="These cannot be undone.">
        <div className="flex flex-wrap gap-2">
          <Btn size="sm" variant="danger" onClick={onResetWeek}>
            Reset current week
          </Btn>
          {historyLength > 0 && (
            <Btn size="sm" variant="danger" onClick={onClearArchive}>
              Clear entire archive
            </Btn>
          )}
        </div>
      </Section>
    </>
  );
}
