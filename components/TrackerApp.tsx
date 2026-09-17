'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_GOAL, DEFAULT_LANGUAGE, DEFAULT_THEME, DEFAULT_WEEK_START } from '../lib/constants';
import {
  addDays,
  average,
  buildArchivedWeek,
  buildMonthlyPeriods,
  buildWeeklyPeriods,
  buildWeightAxis,
  changeWeekStartDay,
  currentWeekRows,
  daysSince,
  collectDailyRowsWithLive,
  defaultWeek,
  estimateTdee,
  expectedFatLossKg,
  fmtDate,
  goalProgress,
  loggingStreak,
  groupWeeksByMonth,
  mergeHistory,
  movingAverage,
  parseStoredData,
  reorderWeekRows,
  rowHasData,
  rowHasValues,
  sortHistoryByDate,
  summaryToArchivedWeek,
  toISODate,
  toNum,
  totalDeficit,
  uid,
  updateArchivedDay,
  weekSummary,
} from '../lib/calc';
import type { SyncStatus } from '../lib/offline-store';
import { localStore, type TrackerStore } from '../lib/storage';
import { applyTheme } from '../lib/theme';
import { I18nProvider, useT } from '../lib/i18n-context';
import { LOCALES } from '../lib/i18n';
import type {
  ArchivedWeek,
  ArchiveViewMode,
  DayPatch,
  DayRow,
  Goal,
  Language,
  Screen,
  Tab,
  ThemeMode,
  WeekStartDay,
} from '../lib/types';
import { BackupNotice, Btn, Toast } from './ui';
import { GoalCard } from './GoalCard';
import { SettingsTab } from './SettingsTab';
import { WeekTab } from './WeekTab';
import { ArchiveTab } from './ArchiveTab';
import { TrendsTab, type DailyWeightPoint, type TrendPoint } from './TrendsTab';

const menuItemClass =
  'w-full rounded-md px-2 py-1.5 text-left text-sm text-zinc-700 dark:text-zinc-300 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100';

const defColor = (v: number | null) => (v === null ? '' : v >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400');

export function TrackerApp(props: {
  store?: TrackerStore;
  account?: { email: string; onSignOut: () => void };
  syncStatus?: SyncStatus;
} = {}) {
  const [language, setLanguage] = useState<Language>(DEFAULT_LANGUAGE);
  return (
    <I18nProvider language={language}>
      <TrackerAppInner {...props} language={language} onLanguageChange={setLanguage} />
    </I18nProvider>
  );
}

function TrackerAppInner({
  store = localStore,
  account,
  syncStatus,
  language,
  onLanguageChange,
}: {
  language: Language;
  onLanguageChange: (language: Language) => void;
  store?: TrackerStore;
  /** Present when signed in; absent for the local-only build. */
  account?: { email: string; onSignOut: () => void };
  syncStatus?: SyncStatus;
}) {
  const { t } = useT();
  const [weekStartDay, setWeekStartDay] = useState<WeekStartDay>(DEFAULT_WEEK_START);
  const [archiveViewMode, setArchiveViewMode] = useState<ArchiveViewMode>('weekly');
  const [week, setWeek] = useState<DayRow[]>(() => currentWeekRows(DEFAULT_WEEK_START));
  const [history, setHistory] = useState<ArchivedWeek[]>([]);
  const [goal, setGoal] = useState<Goal>(DEFAULT_GOAL);
  const [theme, setTheme] = useState<ThemeMode>(DEFAULT_THEME);
  const [lastBackupAt, setLastBackupAt] = useState<string | undefined>(undefined);
  const [screen, setScreen] = useState<Screen>('week');
  const [openPeriods, setOpenPeriods] = useState<Set<string>>(new Set());
  const [compareIds, setCompareIds] = useState<[string, string] | null>(null);
  const [toast, setToast] = useState({ msg: '', visible: false });
  const [menuOpen, setMenuOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const hasLoaded = useRef(false);
  // If the first read fails we must not save: an empty snapshot would wipe stored data.
  const loadFailed = useRef(false);
  const toastTimer = useRef<number | null>(null);
  const saveTimer = useRef<number | null>(null);

  // Load once on mount. Async so a server-backed store can drop in unchanged.
  useEffect(() => {
    let cancelled = false;

    store
      .load()
      .then((parsed) => {
        if (cancelled || !parsed) return;
        const savedStartDay = parsed.weekStartDay ?? DEFAULT_WEEK_START;
        setWeekStartDay(savedStartDay);
        setArchiveViewMode(parsed.archiveViewMode ?? 'weekly');
        setGoal(parsed.goal ?? DEFAULT_GOAL);
        setTheme(parsed.theme ?? DEFAULT_THEME);
        onLanguageChange(parsed.language ?? DEFAULT_LANGUAGE);
        setLastBackupAt(parsed.lastBackupAt);
        setWeek(parsed.week ? reorderWeekRows(parsed.week, savedStartDay) : currentWeekRows(savedStartDay));
        setHistory(sortHistoryByDate(parsed.history ?? []));
      })
      .catch(() => {
        loadFailed.current = true;
        showToast(t('toast.loadFailed'));
      })
      .finally(() => {
        hasLoaded.current = true;
      });

    return () => {
      cancelled = true;
    };
  }, [store, onLanguageChange]);

  // Persist (debounced, and never throws on quota / private mode / a failed request).
  useEffect(() => {
    if (!hasLoaded.current || loadFailed.current) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      store
        .save({ goal, theme, language, lastBackupAt, weekStartDay, archiveViewMode, week, history })
        .catch(() => showToast(t('toast.saveFailed')));
    }, 400);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [store, goal, theme, language, lastBackupAt, weekStartDay, archiveViewMode, week, history]);

  // Keep <html> in step with the chosen theme, and follow the device while on 'system'.
  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);

  // Close dropdowns on outside click.
  useEffect(() => {
    function onClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  function showToast(msg: string) {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ msg, visible: true });
    toastTimer.current = window.setTimeout(() => setToast((prev) => ({ ...prev, visible: false })), 2600);
  }

  function handleWeekStartChange(nextStartDay: WeekStartDay) {
    setWeekStartDay(nextStartDay);
    setWeek((prev) => changeWeekStartDay(prev, nextStartDay));
    showToast(t('toast.startDay', { day: t(`day.${nextStartDay}`) }));
  }

  // ----- derived data -----
  const weeklyPeriods = useMemo(() => buildWeeklyPeriods(history), [history]);
  const monthlyPeriods = useMemo(() => buildMonthlyPeriods(history, LOCALES[language]), [history, language]);
  const displayPeriods = archiveViewMode === 'weekly' ? weeklyPeriods : monthlyPeriods;
  const monthWeeks = useMemo(() => groupWeeksByMonth(weeklyPeriods, monthlyPeriods), [weeklyPeriods, monthlyPeriods]);

  const summary = useMemo(() => weekSummary(week), [week]);

  const weekRangeLabel = useMemo(() => {
    const dates = week.map((r) => r.date).filter(Boolean);
    if (!dates.length) return t('week.startsOn', { day: t(`day.${weekStartDay}`) });
    return `${fmtDate(dates[0])} – ${fmtDate(dates[dates.length - 1])}`;
  }, [week, weekStartDay, t]);

  const dailyRows = useMemo(() => collectDailyRowsWithLive(history, week), [history, week]);

  const goalStats = useMemo(() => goalProgress(dailyRows, goal), [dailyRows, goal]);

  // Only nag once there's something worth losing.
  const backupAgeDays = daysSince(lastBackupAt);
  const backupIsStale = history.length > 0 && (backupAgeDays === null || backupAgeDays >= 14);

  const trendChartData = useMemo<TrendPoint[]>(
    () =>
      displayPeriods.map((p, i) => ({
        period: p.mode === 'monthly' ? p.label : p.periodStart ? fmtDate(p.periodStart) : `P${i + 1}`,
        Weight: p.weight,
        Burn: p.avgBurn,
        Eat: p.avgEat,
        Deficit: p.avgDeficit,
      })),
    [displayPeriods],
  );

  const dailyWeightData = useMemo<DailyWeightPoint[]>(() => {
    const weights = dailyRows.map((d) => toNum(d.weight));
    const trend = movingAverage(weights, 7);
    return dailyRows
      .map((d, i) => ({ date: fmtDate(d.date), Weight: weights[i], Trend: trend[i] }))
      .filter((point) => point.Weight !== null || point.Trend !== null);
  }, [dailyRows]);

  const weightAxis = useMemo(() => {
    const values = [
      ...displayPeriods.map((p) => p.weight),
      ...dailyRows.map((d) => toNum(d.weight)),
    ].filter((v): v is number => v !== null);
    return buildWeightAxis(values);
  }, [displayPeriods, dailyRows]);

  const trendStats = useMemo(() => {
    const dayBurns = dailyRows.map((d) => toNum(d.burn));
    const dayEats = dailyRows.map((d) => toNum(d.eat));
    const dayDeficits = dailyRows.map((d) => {
      const burn = toNum(d.burn);
      const eat = toNum(d.eat);
      return burn !== null && eat !== null ? burn - eat : null;
    });
    const total = totalDeficit(dailyRows);
    const tdee = estimateTdee(dailyRows);
    const weights = displayPeriods.map((p) => p.weight).filter((v): v is number => v !== null);

    return {
      periodsTracked: displayPeriods.length,
      daysTracked: dailyRows.filter(rowHasValues).length,
      avgDailyBurn: average(dayBurns),
      avgDailyEat: average(dayEats),
      avgDailyDeficit: average(dayDeficits),
      totalDeficit: total,
      weightDelta: weights.length >= 2 ? weights[weights.length - 1] - weights[0] : null,
      expectedLossKg: expectedFatLossKg(total),
      tdee: tdee.tdee,
      tdeeDays: tdee.days,
      tdeeDeficit: tdee.tdee !== null && tdee.avgEat !== null ? tdee.tdee - tdee.avgEat : null,
      streak: loggingStreak(dailyRows),
    };
  }, [dailyRows, displayPeriods]);

  const compareData = useMemo(() => {
    if (!compareIds) return null;
    const [a, b] = compareIds.map((id) => displayPeriods.find((p) => p.id === id));
    if (!a || !b) return null;
    return { a, b };
  }, [compareIds, displayPeriods]);

  // ----- mutations -----
  function updateRow(index: number, field: keyof DayRow, value: string) {
    setWeek((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  function archiveWeek() {
    if (!week.some(rowHasValues)) {
      showToast(t('toast.needData'));
      return;
    }

    const days = buildArchivedWeek(week, weekStartDay);
    const item = summaryToArchivedWeek(days, weekStartDay, uid(), new Date().toISOString());

    setHistory((prev) => mergeHistory(prev, [item]));
    setOpenPeriods(new Set());
    setCompareIds(null);

    const lastDate = item.days[item.days.length - 1]?.date;
    const fresh = defaultWeek(weekStartDay);
    if (lastDate) {
      const start = addDays(new Date(`${lastDate}T12:00:00`), 1);
      fresh.forEach((row, i) => {
        row.date = toISODate(addDays(start, i));
      });
    }
    setWeek(fresh);
    showToast(t('toast.archived'));
  }

  function resetWeek() {
    if (!window.confirm(t('confirm.resetWeek'))) return;
    setWeek(currentWeekRows(weekStartDay));
    setMenuOpen(false);
    showToast(t('toast.weekReset'));
  }

  function deleteArchivedWeek(id: string) {
    if (!window.confirm(t('confirm.deleteWeek'))) return;
    setHistory((prev) => prev.filter((w) => w.id !== id));
    if (compareIds?.includes(id)) setCompareIds(null);
    showToast(t('toast.weekRemoved'));
  }

  function updateArchivedDayValues(weekId: string, dayIndex: number, patch: DayPatch) {
    setHistory((prev) => updateArchivedDay(prev, weekId, dayIndex, patch));
    showToast(t('toast.dayUpdated'));
  }

  function clearArchive() {
    if (!window.confirm(t('confirm.clearArchive'))) return;
    setHistory([]);
    setCompareIds(null);
    showToast(t('toast.archiveCleared'));
  }

  function download(filename: string, payload: unknown) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportBackup() {
    const exportedAt = new Date().toISOString();
    download(`cut-tracker-full-${toISODate(new Date())}.json`, {
      goal,
      lastBackupAt: exportedAt,
      theme,
      language,
      weekStartDay,
      archiveViewMode,
      week,
      history,
    });
    setLastBackupAt(exportedAt);
    setMenuOpen(false);
    showToast(t('toast.backupExported'));
  }

  function exportArchiveOnly() {
    download(`cut-tracker-archive-${toISODate(new Date())}.json`, { history });
    showToast(t('toast.archiveExported'));
  }

  function importBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const parsed = parseStoredData(safeParse(ev.target?.result));
      if (!parsed) {
        showToast(t('toast.importBad'));
        return;
      }

      const importedHistory = parsed.history ?? [];
      setHistory((prev) => mergeHistory(prev, importedHistory));

      if (!week.some(rowHasValues) && parsed.week?.some(rowHasValues)) {
        const importedWeekStartDay = parsed.weekStartDay ?? weekStartDay;
        setWeekStartDay(importedWeekStartDay);
        setWeek(reorderWeekRows(parsed.week, importedWeekStartDay));
      }

      // The file on disk is itself a backup: keep its date so the reminder isn't wrong.
      setLastBackupAt(parsed.lastBackupAt ?? new Date().toISOString());
      setOpenPeriods(new Set());
      setCompareIds(null);
      showToast(t('toast.imported', { count: importedHistory.length }));
    };
    reader.onerror = () => showToast(t('toast.importRead'));
    reader.readAsText(file);
    e.target.value = '';
  }

  function toggleOpen(id: string) {
    setOpenPeriods((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function changeViewMode(mode: ArchiveViewMode) {
    setArchiveViewMode(mode);
    setCompareIds(null);
    setOpenPeriods(new Set());
  }

  const tabClass = (t: Tab) =>
    `rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
      screen === t ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 hover:text-zinc-700 dark:hover:text-zinc-300'
    }`;

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <header className="sticky top-0 z-40 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <span className="text-base font-bold tracking-tight">{t('app.name')}</span>
            {syncStatus && syncStatus !== 'synced' && (
              <span
                title={
                  syncStatus === 'offline'
                    ? t('sync.offlineHint')
                    : t('sync.saving')
                }
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  syncStatus === 'offline' ? 'bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {syncStatus === 'offline' ? t('sync.offline') : t('sync.saving')}
              </span>
            )}
            <nav className="flex gap-1">
              {(['week', 'archive', 'trends'] as Tab[]).map((tab) => (
                <button key={tab} onClick={() => setScreen(tab)} className={tabClass(tab)}>
                  {t(`nav.${tab}`)}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Btn size="sm" variant="primary" onClick={archiveWeek} title={t('action.archiveWeekHint')}>
              {t('action.archiveWeek')}
            </Btn>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                title={account?.email ?? t('nav.account')}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold uppercase text-zinc-800 dark:text-zinc-200 transition-colors hover:bg-zinc-200 dark:hover:bg-zinc-700"
              >
                {account?.email?.[0] ?? '?'}
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 shadow-2xl">
                  {account && (
                    <p className="truncate border-b border-zinc-200 dark:border-zinc-800 px-2 pb-2 text-xs text-zinc-500" title={account.email}>
                      {account.email}
                    </p>
                  )}

                  <div className="space-y-0.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setScreen('settings');
                        setMenuOpen(false);
                      }}
                      className={menuItemClass}
                    >
                      {t('nav.settings')}
                    </button>
                    {account && (
                      <button type="button" onClick={account.onSignOut} className={menuItemClass}>
                        {t('nav.signOut')}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {backupIsStale && screen === 'week' && <BackupNotice days={backupAgeDays} onExport={exportBackup} />}

        {screen === 'week' && (
          <WeekTab
            week={week}
            weekRangeLabel={weekRangeLabel}
            summary={summary}
            defColor={defColor}
            onUpdateRow={updateRow}
          />
        )}

        {screen === 'archive' && (
          <ArchiveTab
            displayPeriods={displayPeriods}
            monthWeeks={monthWeeks}
            archiveViewMode={archiveViewMode}
            historyLength={history.length}
            openPeriods={openPeriods}
            compareData={compareData}
            defColor={defColor}
            onSetViewMode={changeViewMode}
            onClearArchive={clearArchive}
            onToggleOpen={toggleOpen}
            onCompare={(aId, bId) => setCompareIds([aId, bId])}
            onCloseCompare={() => setCompareIds(null)}
            onDeleteWeek={deleteArchivedWeek}
            onUpdateDay={updateArchivedDayValues}
          />
        )}

        {screen === 'settings' && (
          <SettingsTab
            email={account?.email}
            weekStartDay={weekStartDay}
            theme={theme}
            language={language}
            archiveViewMode={archiveViewMode}
            historyLength={history.length}
            backupAgeDays={backupAgeDays}
            onWeekStartChange={handleWeekStartChange}
            onArchiveViewModeChange={changeViewMode}
            onThemeChange={setTheme}
            onLanguageChange={onLanguageChange}
            onSignOut={account?.onSignOut}
            onExport={exportBackup}
            onExportArchive={exportArchiveOnly}
            onImport={importBackup}
            onResetWeek={resetWeek}
            onClearArchive={clearArchive}
          />
        )}

        {screen === 'trends' && (
          <>
            <GoalCard goal={goal} progress={goalStats} onChange={setGoal} />
            <TrendsTab
              archiveViewMode={archiveViewMode}
              hasPeriods={displayPeriods.length > 0}
              trendStats={trendStats}
              trendChartData={trendChartData}
              dailyWeightData={dailyWeightData}
              weightAxis={weightAxis}
              defColor={defColor}
              onSetViewMode={changeViewMode}
            />
          </>
        )}
      </main>

      <Toast message={toast.msg} visible={toast.visible} />
    </div>
  );
}

function safeParse(input: unknown): unknown {
  if (typeof input !== 'string') return null;
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}
