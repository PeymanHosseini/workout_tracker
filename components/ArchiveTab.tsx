import React, { useState } from 'react';
import { fmt, fmtSigned, toNum } from '../lib/calc';
import type { ArchiveViewMode, DayPatch, DayRow, DisplayPeriod } from '../lib/types';
import { useT } from '../lib/i18n-context';
import type { Translate } from '../lib/i18n';
import { Btn, EmptyState } from './ui';

type CompareMetric = {
  label: string;
  ka: keyof DisplayPeriod;
  digits?: number;
  /** When true, a decrease is the "good" (green) direction — e.g. weight and intake on a cut. */
  lowerIsBetter?: boolean;
};

const compareMetrics = (t: Translate): CompareMetric[] => [
  { label: `${t('kpi.weight')} (kg)`, ka: 'weight', digits: 1, lowerIsBetter: true },
  { label: t('kpi.avgBurn'), ka: 'avgBurn' },
  { label: t('kpi.avgEat'), ka: 'avgEat', lowerIsBetter: true },
  { label: t('kpi.avgDeficit'), ka: 'avgDeficit' },
  { label: t('kpi.avgProtein'), ka: 'avgProtein' },
  { label: t('kpi.avgCarbs'), ka: 'avgCarb' },
  { label: t('kpi.avgFat'), ka: 'avgFat' },
];

type EditableField = 'burn' | 'eat' | 'protein' | 'carb' | 'fat' | 'weight';

const editInputClass =
  'w-20 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 text-xs text-zinc-900 dark:text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30';

function rowIsEmpty(r: DayRow): boolean {
  return !r.burn && !r.eat && !r.protein && !r.carb && !r.fat && !r.weight;
}

export function ArchiveTab({
  displayPeriods,
  monthWeeks,
  archiveViewMode,
  historyLength,
  openPeriods,
  compareData,
  defColor,
  onSetViewMode,
  onExportArchive,
  onClearArchive,
  onToggleOpen,
  onCompare,
  onCloseCompare,
  onDeleteWeek,
  onUpdateDay,
}: {
  displayPeriods: DisplayPeriod[];
  /** Monthly period id → the archived weeks that fall in that month. */
  monthWeeks: Record<string, DisplayPeriod[]>;
  archiveViewMode: ArchiveViewMode;
  historyLength: number;
  openPeriods: Set<string>;
  compareData: { a: DisplayPeriod; b: DisplayPeriod } | null;
  defColor: (v: number | null) => string;
  onSetViewMode: (mode: ArchiveViewMode) => void;
  onExportArchive: () => void;
  onClearArchive: () => void;
  onToggleOpen: (id: string) => void;
  onCompare: (aId: string, bId: string) => void;
  onCloseCompare: () => void;
  onDeleteWeek: (id: string) => void;
  onUpdateDay: (weekId: string, dayIndex: number, patch: DayPatch) => void;
}) {
  const { t } = useT();
  // Render newest-first while keeping each period's chronological index for "compare with previous".
  const rows = displayPeriods.map((period, index) => ({ period, index })).reverse();

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">{t('archive.title')}</h1>
          <p className="mt-0.5 text-sm text-zinc-500">
            {archiveViewMode === 'weekly'
              ? t('archive.weeksShown', { count: displayPeriods.length })
              : t('archive.monthsShown', { count: displayPeriods.length })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => onSetViewMode('weekly')}
              className={`px-3 py-1.5 text-xs ${archiveViewMode === 'weekly' ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'}`}
            >
              {t('archive.weeklyView')}
            </button>
            <button
              type="button"
              onClick={() => onSetViewMode('monthly')}
              className={`px-3 py-1.5 text-xs ${archiveViewMode === 'monthly' ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'}`}
            >
              {t('archive.monthlyView')}
            </button>
          </div>
          <Btn size="sm" onClick={onExportArchive}>
            {t('archive.export')}
          </Btn>
        </div>
      </div>

      {compareData && (
        <div className="rounded-xl border border-blue-300 dark:border-blue-900/50 bg-white dark:bg-zinc-900 p-5">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">
              {t('archive.comparing', { a: compareData.a.label, b: compareData.b.label })}
            </p>
            <Btn size="sm" variant="ghost" onClick={onCloseCompare}>
              {t('archive.close')}
            </Btn>
          </div>
          <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
            <table className="w-full border-collapse text-sm" style={{ minWidth: 500 }}>
              <thead>
                <tr className="bg-zinc-100 dark:bg-zinc-800 text-xs uppercase tracking-widest text-zinc-500">
                  <th className="px-3 py-2 text-left">{t('archive.metric')}</th>
                  <th className="px-3 py-2 text-left">{compareData.a.label}</th>
                  <th className="px-3 py-2 text-left">{compareData.b.label}</th>
                  <th className="px-3 py-2 text-left">{t('archive.change')}</th>
                </tr>
              </thead>
              <tbody>
                {compareMetrics(t).map(({ label, ka, digits = 0, lowerIsBetter }) => {
                  const va = compareData.a[ka] as number | null;
                  const vb = compareData.b[ka] as number | null;
                  const delta = va !== null && vb !== null ? vb - va : null;
                  const good = lowerIsBetter ? (delta ?? 0) < 0 : (delta ?? 0) > 0;
                  const deltaColor =
                    delta === null || delta === 0 ? 'text-zinc-600 dark:text-zinc-400' : good ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400';
                  return (
                    <tr key={String(ka)} className="border-t border-zinc-200 dark:border-zinc-800">
                      <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">{label}</td>
                      <td className="px-3 py-2 tabular-nums">{fmt(va, digits)}</td>
                      <td className="px-3 py-2 tabular-nums">{fmt(vb, digits)}</td>
                      <td className={`px-3 py-2 font-semibold tabular-nums ${deltaColor}`}>{fmtSigned(delta, digits)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {displayPeriods.length === 0 && (
        <EmptyState icon="📦" title={t('archive.empty')} hint={t('archive.emptyHint')} />
      )}

      <div className="space-y-3">
        {rows.map(({ period, index }) => {
          const isOpen = openPeriods.has(period.id);
          const weeks = monthWeeks[period.id] ?? [];

          return (
            <PeriodCard
              key={period.id}
              period={period}
              isOpen={isOpen}
              onToggle={() => onToggleOpen(period.id)}
              defColor={defColor}
            >
              <PeriodStats period={period} defColor={defColor} />

              {archiveViewMode === 'weekly' ? (
                <DayTable days={period.days} defColor={defColor} onSaveDay={(i, patch) => onUpdateDay(period.id, i, patch)} />
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
                    {t('archive.weeksIn', { month: period.label, count: weeks.length })}
                  </p>
                  {weeks.map((week) => {
                    // A week spanning two months is listed under both, so scope its open state to this month.
                    const nestedId = `${period.id}:${week.id}`;
                    return (
                      <PeriodCard
                        key={nestedId}
                        period={week}
                        isOpen={openPeriods.has(nestedId)}
                        onToggle={() => onToggleOpen(nestedId)}
                        defColor={defColor}
                        nested
                      >
                        <DayTable days={week.days} defColor={defColor} onSaveDay={(i, patch) => onUpdateDay(week.id, i, patch)} />
                        <div className="flex flex-wrap gap-2">
                          <Btn size="sm" variant="danger" onClick={() => onDeleteWeek(week.id)}>
                            {t('archive.deleteWeek')}
                          </Btn>
                        </div>
                      </PeriodCard>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {index > 0 && (
                  <Btn size="sm" onClick={() => onCompare(displayPeriods[index - 1].id, period.id)}>
                    {t('archive.compareWithPrevious')}
                  </Btn>
                )}
                {archiveViewMode === 'weekly' && (
                  <Btn size="sm" variant="danger" onClick={() => onDeleteWeek(period.id)}>
                    {t('archive.deleteWeek')}
                  </Btn>
                )}
              </div>
            </PeriodCard>
          );
        })}
      </div>

      {historyLength > 0 && (
        <div className="flex justify-center pt-4">
          <Btn size="sm" variant="ghost" onClick={onClearArchive} className="text-zinc-500 dark:text-zinc-600 hover:text-red-600 dark:hover:text-red-400">
            {t('archive.clear')}
          </Btn>
        </div>
      )}
    </>
  );
}

function PeriodCard({
  period,
  isOpen,
  onToggle,
  defColor,
  nested = false,
  children,
}: {
  period: DisplayPeriod;
  isOpen: boolean;
  onToggle: () => void;
  defColor: (v: number | null) => string;
  nested?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useT();
  return (
    <div
      className={`overflow-hidden rounded-xl border ${nested ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40' : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'}`}
    >
      <div
        onClick={onToggle}
        className={`flex cursor-pointer items-center justify-between transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800/50 ${nested ? 'px-4 py-3' : 'px-5 py-4'}`}
      >
        <div>
          <p className="text-sm font-semibold">{period.label}</p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-600">{period.subLabel}</p>
        </div>

        <div className="flex items-center gap-6">
          <div className="hidden gap-6 sm:flex">
            {[
              { l: t('kpi.weight'), v: fmt(period.weight, 1), u: 'kg' },
              { l: t('kpi.deficit'), v: fmt(period.avgDeficit), color: defColor(period.avgDeficit) },
              { l: t('kpi.eat'), v: fmt(period.avgEat) },
              { l: t('kpi.protein'), v: fmt(period.avgProtein), u: 'g' },
            ].map(({ l, v, u, color }) => (
              <div key={l} className="text-center">
                <p className={`text-sm font-bold tabular-nums ${color ?? ''}`}>
                  {v}
                  {u ? <span className="ml-0.5 text-xs text-zinc-500">{u}</span> : null}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-600">{l}</p>
              </div>
            ))}
          </div>

          <svg
            className={`h-4 w-4 text-zinc-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </div>

      {isOpen && (
        <div className={`space-y-5 border-t border-zinc-200 dark:border-zinc-800 ${nested ? 'px-4 py-4' : 'px-5 py-5'}`}>{children}</div>
      )}
    </div>
  );
}

function PeriodStats({ period, defColor }: { period: DisplayPeriod; defColor: (v: number | null) => string }) {
  const { t } = useT();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
      {[
        { l: t('kpi.avgBurn'), v: fmt(period.avgBurn), u: 'kcal' },
        { l: t('kpi.avgEat'), v: fmt(period.avgEat), u: 'kcal' },
        { l: t('kpi.avgDeficit'), v: fmt(period.avgDeficit), u: 'kcal', c: defColor(period.avgDeficit) },
        { l: t('kpi.protein'), v: fmt(period.avgProtein), u: 'g' },
        { l: t('kpi.carbs'), v: fmt(period.avgCarb), u: 'g' },
        { l: t('kpi.fat'), v: fmt(period.avgFat), u: 'g' },
        { l: t('kpi.weight'), v: fmt(period.weight, 1), u: 'kg' },
      ].map(({ l, v, u, c }) => (
        <div key={l} className="rounded-lg bg-zinc-100 dark:bg-zinc-800/60 px-3 py-2">
          <p className="mb-0.5 text-xs text-zinc-500">{l}</p>
          <p className={`text-base font-bold tabular-nums ${c ?? ''}`}>
            {v} <span className="text-xs font-normal text-zinc-500 dark:text-zinc-600">{u}</span>
          </p>
        </div>
      ))}
    </div>
  );
}

/** Day-by-day table of an archived week. Each row can be edited in place. */
function DayTable({
  days,
  defColor,
  onSaveDay,
}: {
  days: DayRow[];
  defColor: (v: number | null) => string;
  onSaveDay: (index: number, patch: DayPatch) => void;
}) {
  const { t } = useT();
  const [editing, setEditing] = useState<{ index: number; draft: DayRow } | null>(null);

  function save() {
    if (!editing) return;
    const { day: _day, date: _date, ...patch } = editing.draft;
    onSaveDay(editing.index, patch);
    setEditing(null);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') save();
    if (e.key === 'Escape') setEditing(null);
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
      <table className="w-full border-collapse text-xs" style={{ minWidth: 760 }}>
        <thead>
          <tr className="bg-zinc-100 dark:bg-zinc-800 uppercase tracking-widest text-zinc-500">
            {[t('field.day'), t('field.date'), t('kpi.avgBurn'), t('kpi.eat'), t('kpi.protein'), t('kpi.carbs'), t('kpi.fat'), t('field.deficit'), t('kpi.weight'), ''].map((h, i) => (
              <th key={`${h}-${i}`} className="px-3 py-2 text-left font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((stored, idx) => {
            const isEditing = editing?.index === idx;
            const r = isEditing ? editing.draft : stored;
            const burn = toNum(r.burn);
            const eat = toNum(r.eat);
            const deficit = burn !== null && eat !== null ? burn - eat : null;
            const empty = rowIsEmpty(r);

            const cell = (field: EditableField) =>
              isEditing ? (
                <input
                  type="number"
                  inputMode="decimal"
                  step={field === 'weight' ? '0.1' : undefined}
                  min={0}
                  value={r[field]}
                  placeholder="—"
                  autoFocus={field === 'burn'}
                  onKeyDown={onKeyDown}
                  onChange={(e) => setEditing({ index: idx, draft: { ...r, [field]: e.target.value } })}
                  className={editInputClass}
                />
              ) : (
                r[field] || '—'
              );

            return (
              <tr
                key={`${r.day}-${idx}-${r.date}`}
                className={`group border-t border-zinc-200 dark:border-zinc-800 ${isEditing ? 'bg-blue-50 dark:bg-blue-950/20' : empty ? 'opacity-40 hover:opacity-100' : ''}`}
              >
                <td className="px-3 py-1.5 font-medium text-zinc-700 dark:text-zinc-300">{t(`day.${r.day}`)}</td>
                <td className="px-3 py-1.5 text-zinc-500">{r.date || '—'}</td>
                {(['burn', 'eat', 'protein', 'carb', 'fat'] as const).map((field) => (
                  <td key={field} className="px-3 py-1.5 tabular-nums">
                    {cell(field)}
                  </td>
                ))}
                <td className={`px-3 py-1.5 font-semibold tabular-nums ${defColor(deficit)}`}>{fmt(deficit)}</td>
                <td className="px-3 py-1.5 tabular-nums">{cell('weight')}</td>
                <td className="whitespace-nowrap px-3 py-1.5 text-right">
                  {isEditing ? (
                    <span className="inline-flex gap-1">
                      <Btn size="sm" variant="primary" onClick={save}>
                        {t('archive.saveDay')}
                      </Btn>
                      <Btn size="sm" variant="ghost" onClick={() => setEditing(null)}>
                        {t('archive.cancelDay')}
                      </Btn>
                    </span>
                  ) : (
                    <Btn size="sm" variant="ghost" onClick={() => setEditing({ index: idx, draft: stored })}>
                      {t('archive.editDay')}
                    </Btn>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
