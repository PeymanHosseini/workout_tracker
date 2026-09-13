import { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { CHART_COLORS, NUMERIC_FIELDS, TOOLTIP_STYLE } from '../lib/constants';
import { fmt, toNum } from '../lib/calc';
import type { DayRow, WeekStartDay, WeekSummary } from '../lib/types';
import { KpiCard } from './ui';

const inputClass =
  'w-full rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30';

const FIELD_LABELS: Record<(typeof NUMERIC_FIELDS)[number], string> = {
  burn: 'Burn kcal',
  eat: 'Eat kcal',
  protein: 'Protein g',
  carb: 'Carbs g',
  fat: 'Fat g',
};

export function WeekTab({
  week,
  weekStartDay,
  weekRangeLabel,
  summary,
  defColor,
  onUpdateRow,
}: {
  week: DayRow[];
  weekStartDay: WeekStartDay;
  weekRangeLabel: string;
  summary: WeekSummary;
  defColor: (v: number | null) => string;
  onUpdateRow: (index: number, field: keyof DayRow, value: string) => void;
}) {
  const dailyChartData = useMemo(
    () =>
      week.map((row) => {
        const burn = toNum(row.burn);
        const eat = toNum(row.eat);
        return {
          day: row.day.slice(0, 3),
          Burn: burn,
          Eat: eat,
          Deficit: burn !== null && eat !== null ? burn - eat : null,
        };
      }),
    [week],
  );

  const macroChartData = useMemo(
    () =>
      week.map((row) => ({
        day: row.day.slice(0, 3),
        Protein: toNum(row.protein),
        Carbs: toNum(row.carb),
        Fat: toNum(row.fat),
      })),
    [week],
  );

  return (
    <>
      <div>
        <h1 className="text-xl font-bold">Current Week</h1>
        <p className="mt-0.5 text-sm text-zinc-500">{weekRangeLabel}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard label="Avg Burn" value={fmt(summary.burn)} unit="kcal" />
        <KpiCard label="Avg Eat" value={fmt(summary.eat)} unit="kcal" />
        <KpiCard label="Avg Deficit" value={fmt(summary.deficit)} unit="kcal" color={defColor(summary.deficit)} />
        <KpiCard label="Avg Weight" value={fmt(summary.weight, 1)} unit="kg" />
      </div>

      {/* Desktop / tablet: spreadsheet-style table */}
      <div className="hidden overflow-x-auto rounded-xl border border-zinc-800 sm:block">
        <table className="w-full border-collapse text-sm" style={{ minWidth: 860 }}>
          <thead>
            <tr className="bg-zinc-900 text-xs uppercase tracking-widest text-zinc-500">
              {['Day', 'Date', 'Burn kcal', 'Eat kcal', 'Protein g', 'Carbs g', 'Fat g', 'Deficit', 'Weight kg'].map(
                (h) => (
                  <th key={h} className="px-3 py-3 text-left font-semibold">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {week.map((row, i) => {
              const burn = toNum(row.burn);
              const eat = toNum(row.eat);
              const deficit = burn !== null && eat !== null ? burn - eat : null;

              return (
                <tr key={row.day} className="border-t border-zinc-800 transition-colors hover:bg-zinc-900/60">
                  <td className="whitespace-nowrap px-3 py-2 font-semibold text-zinc-300">{row.day}</td>
                  <td className="px-3 py-2">
                    <input
                      type="date"
                      value={row.date}
                      onChange={(e) => onUpdateRow(i, 'date', e.target.value)}
                      className={inputClass}
                    />
                  </td>
                  {NUMERIC_FIELDS.map((field) => (
                    <td key={field} className="px-3 py-2">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        value={row[field]}
                        onChange={(e) => onUpdateRow(i, field, e.target.value)}
                        placeholder="—"
                        className={inputClass}
                      />
                    </td>
                  ))}
                  <td className={`px-3 py-2 text-xs font-semibold tabular-nums ${defColor(deficit)}`}>{fmt(deficit)}</td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min={0}
                      value={row.weight}
                      onChange={(e) => onUpdateRow(i, 'weight', e.target.value)}
                      placeholder="—"
                      className={inputClass}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile: one stacked card per day, no horizontal scrolling */}
      <div className="space-y-3 sm:hidden">
        {week.map((row, i) => {
          const burn = toNum(row.burn);
          const eat = toNum(row.eat);
          const deficit = burn !== null && eat !== null ? burn - eat : null;

          return (
            <div key={row.day} className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold text-zinc-200">{row.day}</span>
                <span className={`text-xs font-semibold tabular-nums ${defColor(deficit)}`}>
                  {deficit === null ? '—' : `${deficit > 0 ? '+' : ''}${deficit} kcal`}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="col-span-2 block">
                  <span className="mb-1 block text-[11px] uppercase tracking-widest text-zinc-500">Date</span>
                  <input
                    type="date"
                    value={row.date}
                    onChange={(e) => onUpdateRow(i, 'date', e.target.value)}
                    className={inputClass}
                  />
                </label>
                {NUMERIC_FIELDS.map((field) => (
                  <label key={field} className="block">
                    <span className="mb-1 block text-[11px] uppercase tracking-widest text-zinc-500">
                      {FIELD_LABELS[field]}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={row[field]}
                      onChange={(e) => onUpdateRow(i, field, e.target.value)}
                      placeholder="—"
                      className={inputClass}
                    />
                  </label>
                ))}
                <label className="block">
                  <span className="mb-1 block text-[11px] uppercase tracking-widest text-zinc-500">Weight kg</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min={0}
                    value={row.weight}
                    onChange={(e) => onUpdateRow(i, 'weight', e.target.value)}
                    placeholder="—"
                    className={inputClass}
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard label="Avg Protein" value={fmt(summary.protein)} unit="g" />
        <KpiCard label="Avg Carbs" value={fmt(summary.carb)} unit="g" />
        <KpiCard label="Avg Fat" value={fmt(summary.fat)} unit="g" />
        <KpiCard
          label="Weekly Deficit"
          value={summary.deficit !== null ? fmt(summary.deficit * 7) : '—'}
          unit="kcal"
          color={defColor(summary.deficit)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">Daily Burn vs Eat</p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={dailyChartData} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="day" stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
              <YAxis stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Burn" fill={CHART_COLORS.burn} radius={[4, 4, 0, 0]} />
              <Bar dataKey="Eat" fill={CHART_COLORS.eat} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">Daily Macros</p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={macroChartData} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="day" stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
              <YAxis stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Protein" fill={CHART_COLORS.protein} radius={[4, 4, 0, 0]} />
              <Bar dataKey="Carbs" fill={CHART_COLORS.carb} radius={[4, 4, 0, 0]} />
              <Bar dataKey="Fat" fill={CHART_COLORS.fat} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </>
  );
}
