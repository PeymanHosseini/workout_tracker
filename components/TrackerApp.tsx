'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_GOAL, DEFAULT_LANGUAGE, DEFAULT_THEME, DEFAULT_WEEK_START } from '../lib/constants';
import {
  addDays,
  buildArchivedWeek,
  buildCalendarWeeks,
  changeWeekStartDay,
  currentWeekRows,
  daysSince,
  collectDailyRowsWithLive,
  defaultWeek,
  goalProgress,
  mergeHistory,
  parseStoredData,
  reorderWeekRows,
  rowHasValues,
  sortHistoryByDate,
  summaryToArchivedWeek,
  toISODate,
  rollWeekForward,
  todayISO,
  uid,
  updateArchivedDay,
} from '../lib/calc';
import type { SyncStatus } from '../lib/offline-store';
import { localStore, type TrackerStore } from '../lib/storage';
import { useWorkoutLibrary } from '../lib/use-workout-library';
import { useWorkoutSession } from '../lib/use-workout-session';
import { completedSets, onlyCompleted } from '../lib/calc';
import type { WorkoutStore } from '../lib/workout-store';
import type { HealthSettingsStore } from '../lib/health-store';
import { applyGlass, applyTheme, readGlass } from '../lib/theme';
import { I18nProvider, useT } from '../lib/i18n-context';
import type {
  ArchivedWeek,
  ArchiveViewMode,
  DayPatch,
  DayRow,
  Goal,
  Language,
  StoredData,
  Tab,
  ThemeMode,
  WeekStartDay,
} from '../lib/types';
import { AppSkeleton, BackupNotice, Toast } from './ui';
import { SettingsPanel } from './SettingsPanel';
import { WeekTab } from './WeekTab';
import { WorkoutTab } from './WorkoutTab';
import { WorkoutChip } from './ActiveWorkout';
import { ProgressTab, type ProgressView } from './ProgressTab';
import { useFinishedWorkouts } from '../lib/use-finished-workouts';

const defColor = (v: number | null) => (v === null ? '' : v >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400');

export function TrackerApp(props: {
  store?: TrackerStore;
  workoutStore?: WorkoutStore;
  workoutCacheKey?: string;
  account?: { email: string; onSignOut: () => void };
  syncStatus?: SyncStatus;
  healthStore?: HealthSettingsStore;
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
  workoutStore,
  workoutCacheKey,
  account,
  syncStatus,
  healthStore,
  language,
  onLanguageChange,
}: {
  language: Language;
  onLanguageChange: (language: Language) => void;
  store?: TrackerStore;
  /** Workouts need an account; without one the Workout tab is hidden. */
  workoutStore?: WorkoutStore;
  /** Prefix for the device copies of the workout in progress and the exercise library. */
  workoutCacheKey?: string;
  /** Present when signed in; absent for the local-only build. */
  account?: { email: string; onSignOut: () => void };
  syncStatus?: SyncStatus;
  /** Settings → Apple Health; present when signed in. */
  healthStore?: HealthSettingsStore;
}) {
  const { t } = useT();
  const [weekStartDay, setWeekStartDay] = useState<WeekStartDay>(DEFAULT_WEEK_START);
  const [archiveViewMode, setArchiveViewMode] = useState<ArchiveViewMode>('weekly');
  const [week, setWeek] = useState<DayRow[]>(() => currentWeekRows(DEFAULT_WEEK_START));
  const [history, setHistory] = useState<ArchivedWeek[]>([]);
  const [goal, setGoal] = useState<Goal>(DEFAULT_GOAL);
  const [theme, setTheme] = useState<ThemeMode>(DEFAULT_THEME);
  const [lastBackupAt, setLastBackupAt] = useState<string | undefined>(undefined);
  const [screen, setScreen] = useState<Tab>('week');
  const [progressView, setProgressView] = useState<ProgressView>('body');
  const trainingActive = screen === 'progress' && progressView === 'training';
  const finished = useFinishedWorkouts(workoutStore, screen === 'workout' || trainingActive);
  const workouts = useWorkoutLibrary(
    workoutStore,
    screen === 'workout' || trainingActive,
    workoutCacheKey && `${workoutCacheKey}:library`,
  );
  const workoutSession = useWorkoutSession(
    workoutStore,
    workoutCacheKey && `${workoutCacheKey}:session`,
    (done) => {
      finished.add(onlyCompleted(done));
      showToast(
        t('toast.workoutSaved', {
          duration: t('history.minutes', {
            n: Math.max(1, Math.round((Date.parse(done.finishedAt ?? '') - Date.parse(done.startedAt)) / 60_000)),
          }),
          sets: t('log.setCount', { count: completedSets(done).length }),
        }),
      );
    },
  );
  const activeWorkout = workoutSession.session?.workout ?? null;
  const tabs: Tab[] = workoutStore ? ['week', 'workout', 'progress'] : ['week', 'progress'];
  // A week picked in History: the calendar opens there instead of on today.
  const [focusDate, setFocusDate] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState({ msg: '', visible: false });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [glass, setGlass] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  // The highlight glides between tabs, but a language change only makes the labels a different
  // width — gliding there reads as the tab bar twitching, so it snaps instead.
  const [thumbGlides, setThumbGlides] = useState(true);

  const hasLoaded = useRef(false);
  // Until the user's data is in, render a placeholder: the defaults (first weekday, English,
  // 'system' theme) would otherwise flash before the real values replace them.
  const [loaded, setLoaded] = useState(false);
  // If the first read fails we must not save: an empty snapshot would wipe stored data.
  const loadFailed = useRef(false);
  const toastTimer = useRef<number | null>(null);
  const saveTimer = useRef<number | null>(null);

  /** Put loaded data on screen — on the first load and on every re-read. */
  const applyLoaded = useCallback(
    (parsed: StoredData) => {
      const savedStartDay = parsed.weekStartDay ?? DEFAULT_WEEK_START;
      setWeekStartDay(savedStartDay);
      setArchiveViewMode(parsed.archiveViewMode ?? 'weekly');
      setGoal(parsed.goal ?? DEFAULT_GOAL);
      setTheme(parsed.theme ?? DEFAULT_THEME);
      onLanguageChange(parsed.language ?? DEFAULT_LANGUAGE);
      setLastBackupAt(parsed.lastBackupAt);
      setWeek(parsed.week ? reorderWeekRows(parsed.week, savedStartDay) : currentWeekRows(savedStartDay));
      setHistory(sortHistoryByDate(parsed.history ?? []));
    },
    [onLanguageChange],
  );

  const lastRead = useRef(0);

  // Load once on mount. Async so a server-backed store can drop in unchanged.
  useEffect(() => {
    let cancelled = false;
    lastRead.current = Date.now();

    store
      .load()
      .then((parsed) => {
        if (cancelled || !parsed) return;
        applyLoaded(parsed);
      })
      .catch(() => {
        loadFailed.current = true;
        showToast(t('toast.loadFailed'));
      })
      .finally(() => {
        hasLoaded.current = true;
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [store, applyLoaded]);

  // Persist (debounced, and never throws on quota / private mode / a failed request).
  useEffect(() => {
    if (!hasLoaded.current || loadFailed.current) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = null;
      store
        .save({ goal, theme, language, lastBackupAt, weekStartDay, archiveViewMode, week, history })
        .catch(() => showToast(t('toast.saveFailed')));
    }, 400);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    };
  }, [store, goal, theme, language, lastBackupAt, weekStartDay, archiveViewMode, week, history]);

  /*
   * Re-read when the app comes back to the foreground, so days filled in by an Apple Health
   * import or on another device show up without a reload. Only while nothing is waiting to be
   * saved — a re-read must never roll back an edit that hasn't reached the server — and an
   * edit made while the read is in flight wins (the next re-read catches up).
   */
  const refresh = useCallback(
    function refresh(attempt = 0) {
      if (!hasLoaded.current || loadFailed.current || store === localStore) return;
      const busy = () => saveTimer.current !== null || store.isIdle?.() === false;
      const retry = () => {
        if (attempt < 5) window.setTimeout(() => refresh(attempt + 1), 2000);
      };
      if (busy()) return retry();
      lastRead.current = Date.now();
      store
        .load()
        .then((parsed) => {
          if (!parsed) return;
          if (busy()) return retry();
          applyLoaded(parsed);
        })
        .catch(() => {
          // Offline: what's on screen stays; the next foregrounding tries again.
        });
    },
    [store, applyLoaded],
  );

  /*
   * Keep the live week on today. When the app opens (or comes back) in a later week, the weeks
   * it missed are archived — empty ones too, so their days stay editable — and today's week
   * starts. No more pressing Archive Week, which refused an empty week and left you stuck.
   * Then re-read, so days already imported for the new week show up.
   */
  useEffect(() => {
    if (!loaded || loadFailed.current) return;
    const rolled = rollWeekForward(week, weekStartDay, todayISO(), uid, new Date().toISOString());
    if (!rolled) return;
    if (rolled.archived.length) setHistory((prev) => mergeHistory(prev, rolled.archived));
    setWeek(rolled.week);
    window.setTimeout(() => refresh(), 0);
  }, [loaded, week, weekStartDay, refresh]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRead.current > 15_000) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  useEffect(() => setGlass(readGlass()), []);

  const changeGlass = useCallback((on: boolean) => {
    setGlass(on);
    applyGlass(on);
  }, []);

  // Slide the tab highlight to the active tab. Re-measured when labels change width
  // (switching language) or the header resizes.
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const measuredScreen = useRef<Tab | null>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    let frame = 0;
    const measure = () => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) return;
      /*
       * The highlight glides when you switch tabs — that's the point of it. A resize, or a
       * language whose labels are a different width, isn't a move: it snaps for one frame and
       * then the transition comes back, so the bar doesn't twitch on a settings change.
       */
      const tabChanged = measuredScreen.current !== null && measuredScreen.current !== screenRef.current;
      measuredScreen.current = screenRef.current;
      if (!tabChanged) {
        setThumbGlides(false);
        cancelAnimationFrame(frame);
        // Two frames: one to paint the snap, one to restore the transition for the next move.
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => setThumbGlides(true));
        });
      }
      setThumb({ left: active.offsetLeft, width: active.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [screen, language]);

  // Keep <html> in step with the chosen theme, and follow the device while on 'system'.
  useEffect(() => {
    // Before load `theme` is only the default; applying it would flash (e.g. dark on a dark Mac)
    // over the stored choice that the inline script in the layout already applied.
    if (!loaded) return;
    applyTheme(theme);
    if (theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme, loaded]);

  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  // Shrink the page toward the middle of what's on screen, not toward the top of the document —
  // otherwise, scrolled down, the page would visibly slide up as it steps back.
  const [pageOrigin, setPageOrigin] = useState('50% 0px');
  const openSettings = useCallback(() => {
    setPageOrigin(`50% ${Math.round(window.scrollY + window.innerHeight / 2)}px`);
    setSettingsOpen(true);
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
  const calendar = useMemo(() => buildCalendarWeeks(history, week), [history, week]);

  // The header stays clear over the top of the page and frosts once content scrolls under it.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const dailyRows = useMemo(() => collectDailyRowsWithLive(history, week), [history, week]);

  const goalStats = useMemo(() => goalProgress(dailyRows, goal), [dailyRows, goal]);

  // Only nag once there's something worth losing.
  const backupAgeDays = daysSince(lastBackupAt);
  const backupIsStale = history.length > 0 && (backupAgeDays === null || backupAgeDays >= 14);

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
    // The new week may already hold imported days (Apple Health runs ahead of the archive):
    // once the archive is saved, read them in. Deferred so the save it waits for is queued.
    window.setTimeout(() => refresh(), 0);
  }

  function resetWeek() {
    if (!window.confirm(t('confirm.resetWeek'))) return;
    setWeek(currentWeekRows(weekStartDay));
    showToast(t('toast.weekReset'));
  }

  function deleteArchivedWeek(id: string) {
    if (!window.confirm(t('confirm.deleteWeek'))) return;
    setHistory((prev) => prev.filter((w) => w.id !== id));
    showToast(t('toast.weekRemoved'));
  }

  /** Calendar edits save as you type, so no toast per keystroke. */
  function editArchivedDay(weekId: string, dayIndex: number, patch: DayPatch) {
    setHistory((prev) => updateArchivedDay(prev, weekId, dayIndex, patch));
  }

  function clearArchive() {
    if (!window.confirm(t('confirm.clearArchive'))) return;
    setHistory([]);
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
      showToast(t('toast.imported', { count: importedHistory.length }));
    };
    reader.onerror = () => showToast(t('toast.importRead'));
    reader.readAsText(file);
    e.target.value = '';
  }

  function showScreen(next: Tab) {
    setFocusDate(undefined);
    setScreen(next);
  }

  function openWeekInCalendar(date: string) {
    setFocusDate(date);
    setScreen('week');
    window.scrollTo({ top: 0 });
  }

  const tabClass = (t: Tab) =>
    `relative z-10 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors duration-300 sm:px-4 ${
      screen === t ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
    }`;

  return (
    <div className="min-h-screen text-zinc-900 dark:text-zinc-100">
      {/* Colour wash behind the frosted surfaces; only visible in glass mode. */}
      <div aria-hidden className="ambient" />

      {/*
        Everything behind the settings panel. It steps back (shrinks, dims, softens) while the panel
        is open. The colour wash and the panel itself stay outside: a transformed ancestor would
        re-anchor their fixed positioning.
      */}
      <div
        className={`app-page ${settingsOpen ? 'is-behind' : ''}`}
        style={{ transformOrigin: pageOrigin }}
        aria-hidden={settingsOpen || undefined}
      >
      <header data-scrolled={scrolled} className="chrome sticky top-0 z-40">
        {/*
          Three columns rather than a flex row: the tabs sit in the middle one and stay put, so a
          badge appearing on the left (or a longer name on the right) can't nudge them sideways.
        */}
        <div className="mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-violet-500 text-white shadow-sm"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 17l6-6 4 4 8-8" />
                <path d="M14 7h7v7" />
              </svg>
            </span>
            <span className="hidden text-base font-semibold tracking-tight sm:inline">{t('app.name')}</span>
            {syncStatus && syncStatus !== 'synced' && (
              <span
                title={syncStatus === 'offline' ? t('sync.offlineHint') : t('sync.saving')}
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  syncStatus === 'offline'
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                    : 'bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                }`}
              >
                {syncStatus === 'offline' ? t('sync.offline') : t('sync.saving')}
              </span>
            )}
          </div>

          <nav
            ref={navRef}
            className={`track relative flex rounded-full p-1 transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          >
            {thumb && (
              <span
                aria-hidden
                className={`thumb absolute inset-y-1 left-0 rounded-full ${
                  thumbGlides ? 'transition-[transform,width] duration-500 ease-sheet' : ''
                }`}
                style={{ width: thumb.width, transform: `translateX(${thumb.left}px)` }}
              />
            )}
            {tabs.map((tab) => (
              <button
                key={tab}
                onClick={() => showScreen(tab)}
                aria-current={screen === tab ? 'page' : undefined}
                className={tabClass(tab)}
              >
                {t(`nav.${tab}`)}
              </button>
            ))}
          </nav>

          <div className="flex items-center justify-end gap-2">
            {loaded && activeWorkout && screen !== 'workout' && (
              <WorkoutChip workout={activeWorkout} onOpen={() => showScreen('workout')} />
            )}
            <button
              type="button"
              onClick={openSettings}
              title={account?.email ?? t('nav.account')}
              aria-label={t('nav.account')}
              aria-haspopup="dialog"
              aria-expanded={settingsOpen}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-500 text-sm font-semibold uppercase text-white shadow-sm ring-2 ring-transparent transition hover:ring-blue-500/30 active:scale-95 focus:outline-none focus-visible:ring-blue-500/50"
            >
              {account?.email?.[0] ?? (
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {!loaded ? (
          <AppSkeleton />
        ) : (
        <div key={`${screen}-${focusDate ?? ''}`} className="animate-screen-in space-y-8">
        {screen === 'week' && (
          <WeekTab
            week={week}
            calendar={calendar}
            defColor={defColor}
            banner={backupIsStale ? <BackupNotice days={backupAgeDays} onExport={exportBackup} /> : null}
            onUpdateRow={updateRow}
            onUpdateArchivedDay={editArchivedDay}
            onArchiveWeek={archiveWeek}
            focusDate={focusDate}
          />
        )}

        {screen === 'workout' && workoutStore && (
          <WorkoutTab
            library={workouts}
            session={workoutSession}
            history={finished}
            weekStartDay={weekStartDay}
            onToast={showToast}
          />
        )}

        {screen === 'progress' && (
          <ProgressTab
            goal={goal}
            goalStats={goalStats}
            dailyRows={dailyRows}
            history={history}
            onGoalChange={setGoal}
            onOpenWeek={openWeekInCalendar}
            onDeleteWeek={deleteArchivedWeek}
            view={progressView}
            onViewChange={setProgressView}
            training={
              workoutStore
                ? {
                    // Names and muscle groups come from the library; wait for both.
                    status: workouts.status === 'error' ? 'error' : workouts.status === 'ready' ? finished.status : 'loading',
                    workouts: finished.workouts,
                    exercises: workouts.exercises,
                    weekStartDay,
                  }
                : undefined
            }
          />
        )}
        </div>
        )}
      </main>
      </div>

      <SettingsPanel
        open={settingsOpen}
        glass={glass}
        onGlassChange={changeGlass}
        onClose={closeSettings}
        email={account?.email}
        weekStartDay={weekStartDay}
        theme={theme}
        language={language}
        historyLength={history.length}
        backupAgeDays={backupAgeDays}
        onWeekStartChange={handleWeekStartChange}
        onThemeChange={setTheme}
        onLanguageChange={onLanguageChange}
        onSignOut={account?.onSignOut}
        onExport={exportBackup}
        onExportArchive={exportArchiveOnly}
        onImport={importBackup}
        onResetWeek={resetWeek}
        onClearArchive={clearArchive}
        health={healthStore}
      />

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
