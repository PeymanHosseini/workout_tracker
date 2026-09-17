'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ALL_DAYS, DEFAULT_WEEK_START, STORAGE_KEY } from '../lib/constants';
import {
  addDays,
  average,
  buildArchivedWeek,
  buildMonthlyPeriods,
  buildWeeklyPeriods,
  buildWeightAxis,
  changeWeekStartDay,
  collectDailyRowsWithLive,
  defaultWeek,
  expectedFatLossKg,
  fmtDate,
  getLastFilledWeight,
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
import type { ArchivedWeek, ArchiveViewMode, DayPatch, DayRow, Tab, WeekStartDay } from '../lib/types';
import { Btn, Toast } from './ui';
import { WeekTab } from './WeekTab';
import { ArchiveTab } from './ArchiveTab';
import { TrendsTab, type DailyWeightPoint, type TrendPoint } from './TrendsTab';

const defColor = (v: number | null) => (v === null ? '' : v >= 0 ? 'text-emerald-400' : 'text-red-400');

export function TrackerApp() {
  const [weekStartDay, setWeekStartDay] = useState<WeekStartDay>(DEFAULT_WEEK_START);
  const [archiveViewMode, setArchiveViewMode] = useState<ArchiveViewMode>('weekly');
  const [week, setWeek] = useState<DayRow[]>(defaultWeek(DEFAULT_WEEK_START));
  const [history, setHistory] = useState<ArchivedWeek[]>([]);
  const [tab, setTab] = useState<Tab>('week');
  const [openPeriods, setOpenPeriods] = useState<Set<string>>(new Set());
  const [compareIds, setCompareIds] = useState<[string, string] | null>(null);
  const [toast, setToast] = useState({ msg: '', visible: false });
  const [weekStartMenuOpen, setWeekStartMenuOpen] = useState(false);
  const [fillMenuOpen, setFillMenuOpen] = useState(false);
  const [fillDateValue, setFillDateValue] = useState('');

  const weekStartMenuRef = useRef<HTMLDivElement | null>(null);
  const fillMenuRef = useRef<HTMLDivElement | null>(null);
  const hasLoaded = useRef(false);
  const toastTimer = useRef<number | null>(null);
  const saveTimer = useRef<number | null>(null);

  // Load once on mount.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? parseStoredData(JSON.parse(raw)) : null;
      if (parsed) {
        const savedStartDay = parsed.weekStartDay ?? DEFAULT_WEEK_START;
        setWeekStartDay(savedStartDay);
        setArchiveViewMode(parsed.archiveViewMode ?? 'weekly');
        setWeek(reorderWeekRows(parsed.week ?? defaultWeek(savedStartDay), savedStartDay));
        setHistory(sortHistoryByDate(parsed.history ?? []));
      }
    } catch {
      // ignore corrupt storage — start fresh
    } finally {
      hasLoaded.current = true;
    }
  }, []);

  // Persist (debounced, guarded, and never throws on quota / private mode).
  useEffect(() => {
    if (!hasLoaded.current) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ weekStartDay, archiveViewMode, week, history }),
        );
      } catch {
        showToast('Could not save — storage may be full.');
      }
    }, 400);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [weekStartDay, archiveViewMode, week, history]);

  // Close dropdowns on outside click.
  useEffect(() => {
    function onClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (weekStartMenuRef.current && !weekStartMenuRef.current.contains(target)) setWeekStartMenuOpen(false);
      if (fillMenuRef.current && !fillMenuRef.current.contains(target)) setFillMenuOpen(false);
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
    setWeekStartMenuOpen(false);
    showToast(`Week now starts on ${nextStartDay}.`);
  }

  // ----- derived data -----
  const weeklyPeriods = useMemo(() => buildWeeklyPeriods(history), [history]);
  const monthlyPeriods = useMemo(() => buildMonthlyPeriods(history), [history]);
  const displayPeriods = archiveViewMode === 'weekly' ? weeklyPeriods : monthlyPeriods;
  const monthWeeks = useMemo(() => groupWeeksByMonth(weeklyPeriods, monthlyPeriods), [weeklyPeriods, monthlyPeriods]);

  const summary = useMemo(() => weekSummary(week), [week]);

  const weekRangeLabel = useMemo(() => {
    const dates = week.map((r) => r.date).filter(Boolean);
    if (!dates.length) return `Week starts on ${weekStartDay}`;
    return `${fmtDate(dates[0])} – ${fmtDate(dates[dates.length - 1])}`;
  }, [week, weekStartDay]);

  const dailyRows = useMemo(() => collectDailyRowsWithLive(history, week), [history, week]);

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

  function applyFillDates() {
    const base = new Date(`${fillDateValue}T12:00:00`);
    if (Number.isNaN(base.getTime())) {
      showToast('Pick a valid start date first.');
      return;
    }
    setWeek((prev) => prev.map((row, i) => ({ ...row, date: toISODate(addDays(base, i)) })));
    setFillMenuOpen(false);
    showToast('Dates filled.');
  }

  function archiveWeek(advance: boolean) {
    if (!week.some(rowHasData)) {
      showToast('Add some data before archiving.');
      return;
    }

    const days = buildArchivedWeek(week, weekStartDay);
    const item = summaryToArchivedWeek(days, weekStartDay, uid(), new Date().toISOString());

    setHistory((prev) => mergeHistory(prev, [item]));
    setOpenPeriods(new Set());
    setCompareIds(null);

    if (advance) {
      const lastWeight = getLastFilledWeight(item.days);
      const lastDate = item.days[item.days.length - 1]?.date;
      const fresh = defaultWeek(weekStartDay);
      if (lastDate) {
        const start = addDays(new Date(`${lastDate}T12:00:00`), 1);
        fresh.forEach((row, i) => {
          row.date = toISODate(addDays(start, i));
        });
      }
      if (lastWeight) fresh[0].weight = lastWeight;
      setWeek(fresh);
      showToast('Archived. Next week started.');
    } else {
      showToast('Week archived and added by date.');
    }
  }

  function resetWeek() {
    if (!window.confirm('Reset current week? All unsaved data will be lost.')) return;
    setWeek(defaultWeek(weekStartDay));
    showToast('Week reset.');
  }

  function deleteArchivedWeek(id: string) {
    if (!window.confirm('Delete this archived week?')) return;
    setHistory((prev) => prev.filter((w) => w.id !== id));
    if (compareIds?.includes(id)) setCompareIds(null);
    showToast('Week removed from archive.');
  }

  function updateArchivedDayValues(weekId: string, dayIndex: number, patch: DayPatch) {
    setHistory((prev) => updateArchivedDay(prev, weekId, dayIndex, patch));
    showToast('Day updated.');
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
    download(`cut-tracker-full-${toISODate(new Date())}.json`, { weekStartDay, archiveViewMode, week, history });
    showToast('Full backup exported.');
  }

  function exportArchiveOnly() {
    download(`cut-tracker-archive-${toISODate(new Date())}.json`, { history });
    showToast('Archive exported.');
  }

  function importBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const parsed = parseStoredData(safeParse(ev.target?.result));
      if (!parsed) {
        showToast('Not a valid Cut Tracker backup.');
        return;
      }

      const importedHistory = parsed.history ?? [];
      setHistory((prev) => mergeHistory(prev, importedHistory));

      if (!week.some(rowHasData) && parsed.week) {
        const importedWeekStartDay = parsed.weekStartDay ?? weekStartDay;
        setWeekStartDay(importedWeekStartDay);
        setWeek(reorderWeekRows(parsed.week, importedWeekStartDay));
      }

      setOpenPeriods(new Set());
      setCompareIds(null);
      showToast(`Imported ${importedHistory.length} week(s) and merged archive.`);
    };
    reader.onerror = () => showToast('Could not read that file.');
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
      tab === t ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-500 hover:bg-zinc-800/50 hover:text-zinc-300'
    }`;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-40 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <span className="text-base font-bold tracking-tight">Cut Tracker</span>
            <nav className="flex gap-1">
              {(['week', 'archive', 'trends'] as Tab[]).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={tabClass(t)}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative" ref={weekStartMenuRef}>
              <button
                type="button"
                onClick={() => setWeekStartMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 transition-colors hover:bg-zinc-800"
              >
                Start: {weekStartDay}
                <svg className={`h-4 w-4 transition-transform ${weekStartMenuOpen ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {weekStartMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-44 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl">
                  {ALL_DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleWeekStartChange(day)}
                      className={`block w-full px-3 py-2 text-left text-sm transition-colors ${
                        weekStartDay === day ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-300 hover:bg-zinc-800/80'
                      }`}
                    >
                      {day}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Btn size="sm" variant="primary" onClick={() => archiveWeek(false)}>
              Archive Week
            </Btn>
            <Btn size="sm" onClick={() => archiveWeek(true)} title="Archive and pre-fill next week's dates">
              Archive &amp; Next
            </Btn>

            <div className="relative" ref={fillMenuRef}>
              <Btn size="sm" onClick={() => setFillMenuOpen((prev) => !prev)}>
                Fill Dates
              </Btn>
              {fillMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-zinc-800 bg-zinc-900 p-3 shadow-2xl">
                  <label className="mb-1 block text-xs text-zinc-400">{weekStartDay} (week start) date</label>
                  <input
                    type="date"
                    value={fillDateValue}
                    onChange={(e) => setFillDateValue(e.target.value)}
                    className="mb-2 w-full rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                  />
                  <Btn size="sm" variant="primary" onClick={applyFillDates} className="w-full justify-center">
                    Apply to week
                  </Btn>
                </div>
              )}
            </div>

            <Btn size="sm" onClick={exportBackup}>
              Export All
            </Btn>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 transition-colors hover:bg-zinc-700">
              Import
              <input type="file" accept=".json,application/json" className="hidden" onChange={importBackup} />
            </label>
            <Btn size="sm" variant="danger" onClick={resetWeek}>
              Reset
            </Btn>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {tab === 'week' && (
          <WeekTab
            week={week}
            weekStartDay={weekStartDay}
            weekRangeLabel={weekRangeLabel}
            summary={summary}
            defColor={defColor}
            onUpdateRow={updateRow}
          />
        )}

        {tab === 'archive' && (
          <ArchiveTab
            displayPeriods={displayPeriods}
            monthWeeks={monthWeeks}
            archiveViewMode={archiveViewMode}
            historyLength={history.length}
            openPeriods={openPeriods}
            compareData={compareData}
            defColor={defColor}
            onSetViewMode={changeViewMode}
            onExportArchive={exportArchiveOnly}
            onClearArchive={() => {
              if (window.confirm('Clear entire archive?')) {
                setHistory([]);
                setCompareIds(null);
                showToast('Archive cleared.');
              }
            }}
            onToggleOpen={toggleOpen}
            onCompare={(aId, bId) => setCompareIds([aId, bId])}
            onCloseCompare={() => setCompareIds(null)}
            onDeleteWeek={deleteArchivedWeek}
            onUpdateDay={updateArchivedDayValues}
          />
        )}

        {tab === 'trends' && (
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
