import { useEffect, useMemo, useState } from 'react';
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
import { fmt, fmtDate, rowHasValues, todayISO, toNum } from '../lib/calc';
import type { DayRow, WeekSummary } from '../lib/types';
import { useT } from '../lib/i18n-context';
import type { Translate } from '../lib/i18n';
import { KpiCard } from './ui';

const inputClass =
  'w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 text-xs text-zinc-900 dark:text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30';

const inputClassLg =
  'w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-3 py-2.5 text-lg tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30';

type EntryField = (typeof NUMERIC_FIELDS)[number] | 'weight';

/** Calories on one row, macros on the next; weight is asked for separately. */
const CALORIE_FIELDS = NUMERIC_FIELDS.filter((f) => f === 'burn' || f === 'eat');
const MACRO_FIELDS = NUMERIC_FIELDS.filter((f) => f !== 'burn' && f !== 'eat');

const fieldLabel = (t: Translate, field: EntryField) => t(`field.${field}`);

const tableHeaders = (t: Translate) => [
  t('field.day'),
  t('field.date'),
  ...NUMERIC_FIELDS.map((f) => fieldLabel(t, f)),
  t('field.deficit'),
  t('field.weight'),
];

function deficitOf(row: DayRow): number | null {
  const burn = toNum(row.burn);
  const eat = toNum(row.eat);
  return burn !== null && eat !== null ? burn - eat : null;
}

/** The labelled inputs for one day — used by the today card and by an expanded row. */
function DayFields({
  row,
  index,
  size,
  onUpdateRow,
}: {
  row: DayRow;
  index: number;
  size: 'sm' | 'lg';
  onUpdateRow: (index: number, field: keyof DayRow, value: string) => void;
}) {
  const { t } = useT();
  // Weigh-ins are occasional, so the field stays out of the way until asked for.
  const [showWeight, setShowWeight] = useState(row.weight !== '');

  const field = (name: EntryField) => (
    <label key={name} className="block">
      <span className="mb-1 block text-[11px] uppercase tracking-widest text-zinc-500">{fieldLabel(t, name)}</span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={name === 'weight' ? '0.1' : undefined}
        value={row[name]}
        onChange={(e) => onUpdateRow(index, name, e.target.value)}
        placeholder="—"
        className={size === 'lg' ? inputClassLg : inputClass}
      />
    </label>
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">{CALORIE_FIELDS.map(field)}</div>
      <div className="grid grid-cols-3 gap-3">{MACRO_FIELDS.map(field)}</div>

      {showWeight ? (
        <div className="grid grid-cols-2 gap-3">
          {field('weight')}
          {row.weight === '' && (
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => setShowWeight(false)}
                className="pb-2 text-xs text-zinc-500 transition-colors hover:text-zinc-700 dark:hover:text-zinc-300"
              >
                {t('week.cancel')}
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowWeight(true)}
          className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs text-zinc-600 dark:text-zinc-400 transition-colors hover:border-zinc-400 dark:hover:border-zinc-600 hover:text-zinc-800 dark:hover:text-zinc-200"
        >
          {t('week.addWeighIn')}
        </button>
      )}
    </div>
  );
}

export function WeekTab({
  week,
  weekRangeLabel,
  summary,
  defColor,
  onUpdateRow,
}: {
  week: DayRow[];
  weekRangeLabel: string;
  summary: WeekSummary;
  defColor: (v: number | null) => string;
  onUpdateRow: (index: number, field: keyof DayRow, value: string) => void;
}) {
  const { t } = useT();
  // Resolved after mount: server and browser can sit in different timezones.
  const [today, setToday] = useState('');
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [showCharts, setShowCharts] = useState(false);

  useEffect(() => setToday(todayISO()), []);

  const todayIndex = week.findIndex((row) => row.date !== '' && row.date === today);
  const loggedDays = week.filter(rowHasValues).length;

  const dailyChartData = useMemo(
    () =>
      week.map((row) => ({
        day: t(`day.${row.day}`).slice(0, 3),
        Burn: toNum(row.burn),
        Eat: toNum(row.eat),
        Deficit: deficitOf(row),
      })),
    [week, t],
  );

  const macroChartData = useMemo(
    () =>
      week.map((row) => ({
        day: t(`day.${row.day}`).slice(0, 3),
        Carbs: toNum(row.carb),
        Fat: toNum(row.fat),
        Protein: toNum(row.protein),
      })),
    [week, t],
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{t('week.title')}</h1>
          <p className="mt-0.5 text-sm text-zinc-500">{weekRangeLabel}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1 text-xs text-zinc-600 dark:text-zinc-400">
            {t('week.logged')} <span className="font-semibold text-zinc-800 dark:text-zinc-200">{loggedDays}</span>
            {t('week.loggedOf')}
          </span>
          <button
            type="button"
            onClick={() => setShowTable((prev) => !prev)}
            className="hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1 text-xs text-zinc-600 dark:text-zinc-400 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-800 dark:hover:text-zinc-200 sm:block"
          >
            {showTable ? t('week.dayView') : t('week.tableView')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard label={t('kpi.avgBurn')} value={fmt(summary.burn)} unit="kcal" />
        <KpiCard label={t('kpi.avgEat')} value={fmt(summary.eat)} unit="kcal" />
        <KpiCard label={t('kpi.avgDeficit')} value={fmt(summary.deficit)} unit="kcal" color={defColor(summary.deficit)} />
        <KpiCard label={t('kpi.avgWeight')} value={fmt(summary.weight, 1)} unit="kg" />
      </div>

      {showTable ? (
        /* Spreadsheet view: the whole week at once, dates editable. */
        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full border-collapse text-sm" style={{ minWidth: 860 }}>
            <thead>
              <tr className="bg-white dark:bg-zinc-900 text-xs uppercase tracking-widest text-zinc-500">
                {tableHeaders(t).map((h) => (
                  <th key={h} className="px-3 py-3 text-left font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {week.map((row, i) => (
                <tr key={row.day} className="border-t border-zinc-200 dark:border-zinc-800 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60">
                  <td className="whitespace-nowrap px-3 py-2 font-semibold text-zinc-700 dark:text-zinc-300">{t(`day.${row.day}`)}</td>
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
                  <td className={`px-3 py-2 text-xs font-semibold tabular-nums ${defColor(deficitOf(row))}`}>
                    {fmt(deficitOf(row))}
                  </td>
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
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {todayIndex < 0 && today !== '' && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 text-sm text-zinc-600 dark:text-zinc-400">
              {t('week.notInWeek', { date: fmtDate(today) })}
            </div>
          )}

          {todayIndex >= 0 && (
            <div className="rounded-xl border border-blue-300 dark:border-blue-900/60 bg-white dark:bg-zinc-900 p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
                    {t('week.today')}
                  </p>
                  <p className="text-lg font-bold">
                    {t(`day.${week[todayIndex].day}`)}{' '}
                    <span className="text-sm font-normal text-zinc-500">{fmtDate(week[todayIndex].date)}</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className={`text-2xl font-bold tabular-nums ${defColor(deficitOf(week[todayIndex]))}`}>
                    {fmt(deficitOf(week[todayIndex]))}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-600">{t('week.deficitKcal')}</p>
                </div>
              </div>
              <DayFields row={week[todayIndex]} index={todayIndex} size="lg" onUpdateRow={onUpdateRow} />
            </div>
          )}

          {/* The rest of the week stays collapsed until you need it. */}
          <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            {week.map((row, i) => {
              if (i === todayIndex) return null;
              const isOpen = openDay === i;
              const deficit = deficitOf(row);
              const logged = rowHasValues(row);

              return (
                <div key={row.day} className="border-b border-zinc-200 dark:border-zinc-800 last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setOpenDay(isOpen ? null : i)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800/50"
                  >
                    <span className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className={`h-1.5 w-1.5 rounded-full ${logged ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-700'}`}
                      />
                      <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{t(`day.${row.day}`)}</span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-600">{fmtDate(row.date)}</span>
                    </span>
                    <span className="flex items-center gap-4">
                      {row.weight && <span className="text-xs tabular-nums text-zinc-600 dark:text-zinc-400">{row.weight} kg</span>}
                      <span className={`text-sm font-semibold tabular-nums ${defColor(deficit)}`}>{fmt(deficit)}</span>
                      <svg
                        className={`h-4 w-4 text-zinc-500 dark:text-zinc-600 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-zinc-200 dark:border-zinc-800 px-4 py-4">
                      <DayFields row={row} index={i} size="sm" onUpdateRow={onUpdateRow} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <button
          type="button"
          onClick={() => setShowCharts((prev) => !prev)}
          className="flex w-full items-center justify-between px-5 py-3 text-left transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800/50"
        >
          <span className="text-xs font-semibold uppercase tracking-widest text-zinc-500">{t('week.macrosAndCharts')}</span>
          <svg
            className={`h-4 w-4 text-zinc-500 dark:text-zinc-600 transition-transform ${showCharts ? 'rotate-180' : ''}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {showCharts && (
          <div className="space-y-4 border-t border-zinc-200 dark:border-zinc-800 p-5">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <KpiCard label={t('kpi.avgCarbs')} value={fmt(summary.carb)} unit="g" />
              <KpiCard label={t('kpi.avgFat')} value={fmt(summary.fat)} unit="g" />
              <KpiCard label={t('kpi.avgProtein')} value={fmt(summary.protein)} unit="g" />
              <KpiCard
                label={t('week.weeklyDeficit')}
                value={summary.deficit !== null ? fmt(summary.deficit * 7) : '—'}
                unit="kcal"
                color={defColor(summary.deficit)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40 p-5">
                <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">{t('week.burnVsEat')}</p>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={dailyChartData} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                    <XAxis dataKey="day" stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
                    <YAxis stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Burn" name={t('kpi.avgBurn')} fill={CHART_COLORS.burn} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Eat" name={t('kpi.eat')} fill={CHART_COLORS.eat} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40 p-5">
                <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">{t('week.dailyMacros')}</p>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={macroChartData} barGap={2}>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                    <XAxis dataKey="day" stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
                    <YAxis stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Carbs" name={t('kpi.carbs')} fill={CHART_COLORS.carb} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Fat" name={t('kpi.fat')} fill={CHART_COLORS.fat} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Protein" name={t('kpi.protein')} fill={CHART_COLORS.protein} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
