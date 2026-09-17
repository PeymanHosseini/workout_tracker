import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { CHART_COLORS, TOOLTIP_STYLE } from '../lib/constants';
import { fmt, fmtSigned } from '../lib/calc';
import type { ArchiveViewMode } from '../lib/types';
import { KpiCard, EmptyState } from './ui';

export type TrendStats = {
  periodsTracked: number;
  daysTracked: number;
  avgDailyBurn: number | null;
  avgDailyEat: number | null;
  avgDailyDeficit: number | null;
  totalDeficit: number;
  weightDelta: number | null;
  expectedLossKg: number;
  /** Maintenance calories derived from intake + measured weight trend. */
  tdee: number | null;
  tdeeDays: number;
  tdeeDeficit: number | null;
  streak: number;
};

export type TrendPoint = {
  period: string;
  Weight: number | null;
  Burn: number | null;
  Eat: number | null;
  Deficit: number | null;
};

export type DailyWeightPoint = {
  date: string;
  Weight: number | null;
  Trend: number | null;
};

const periodWord = (mode: ArchiveViewMode) => (mode === 'weekly' ? 'Week' : 'Month');

export function TrendsTab({
  archiveViewMode,
  hasPeriods,
  trendStats,
  trendChartData,
  dailyWeightData,
  weightAxis,
  defColor,
  onSetViewMode,
}: {
  archiveViewMode: ArchiveViewMode;
  hasPeriods: boolean;
  trendStats: TrendStats;
  trendChartData: TrendPoint[];
  dailyWeightData: DailyWeightPoint[];
  weightAxis: { domain: [number, number]; ticks: number[] };
  defColor: (v: number | null) => string;
  onSetViewMode: (mode: ArchiveViewMode) => void;
}) {
  // Did the deficit predict the scale? Positive when you lost less than the deficit implies.
  const reconciliation =
    trendStats.weightDelta !== null ? trendStats.expectedLossKg - -trendStats.weightDelta : null;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">Trends</h1>
          <p className="mt-0.5 text-sm text-zinc-500">
            {trendStats.periodsTracked} archived {archiveViewMode === 'weekly' ? 'weeks' : 'months'} ·{' '}
            {trendStats.daysTracked} days logged (current week included)
          </p>
        </div>
        <div className="inline-flex overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => onSetViewMode('weekly')}
            className={`px-3 py-1.5 text-xs ${archiveViewMode === 'weekly' ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'}`}
          >
            Weekly charts
          </button>
          <button
            type="button"
            onClick={() => onSetViewMode('monthly')}
            className={`px-3 py-1.5 text-xs ${archiveViewMode === 'monthly' ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'}`}
          >
            Monthly charts
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard label={archiveViewMode === 'weekly' ? 'Weeks Tracked' : 'Months Tracked'} value={String(trendStats.periodsTracked)} />
        <KpiCard
          label="Current Streak"
          value={String(trendStats.streak)}
          unit={trendStats.streak === 1 ? 'day' : 'days'}
          hint={`${trendStats.daysTracked} days logged in total`}
        />
        <KpiCard
          label="Avg Daily Deficit"
          value={fmt(trendStats.avgDailyDeficit)}
          unit="kcal"
          color={defColor(trendStats.avgDailyDeficit)}
        />
        <KpiCard
          label="Total Weight Δ"
          value={fmtSigned(trendStats.weightDelta, 1)}
          unit="kg"
          color={
            trendStats.weightDelta === null ? '' : trendStats.weightDelta <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard label="Avg Daily Burn" value={fmt(trendStats.avgDailyBurn)} unit="kcal" />
        <KpiCard label="Avg Daily Eat" value={fmt(trendStats.avgDailyEat)} unit="kcal" />
        <KpiCard
          label="Est. Fat Loss"
          value={fmt(trendStats.expectedLossKg, 1)}
          unit="kg"
          color={trendStats.expectedLossKg > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}
          hint="From total deficit ÷ 7700"
        />
        <KpiCard
          label="Predicted vs Actual"
          value={reconciliation === null ? '—' : fmtSigned(reconciliation, 1)}
          unit="kg"
          hint={reconciliation === null ? 'Need 2+ weigh-ins' : 'Deficit-loss minus scale-loss'}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard
          label="Est. Maintenance (TDEE)"
          value={fmt(trendStats.tdee)}
          unit="kcal"
          hint={
            trendStats.tdee === null
              ? 'Needs ~2 weeks of intake and weigh-ins'
              : `From ${trendStats.tdeeDays} days of intake vs your measured weight trend`
          }
        />
        <KpiCard
          label="Real Daily Deficit"
          value={fmt(trendStats.tdeeDeficit)}
          unit="kcal"
          color={defColor(trendStats.tdeeDeficit)}
          hint="Maintenance minus what you actually ate"
        />
      </div>

      {!hasPeriods && (
        <EmptyState icon="📈" title="No data yet" hint="Archive a few weeks to see your trends." />
      )}

      {hasPeriods && (
        <div className="space-y-4">
          {dailyWeightData.length > 0 && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
              <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">
                Daily Weight &amp; 7-day Trend
              </p>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={dailyWeightData} margin={{ top: 8, right: 28, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="date" stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} tickMargin={8} minTickGap={24} />
                  <YAxis
                    stroke={CHART_COLORS.axis}
                    tick={{ fontSize: 11 }}
                    tickMargin={10}
                    width={46}
                    domain={weightAxis.domain}
                    ticks={weightAxis.ticks}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="Weight"
                    stroke={CHART_COLORS.weight}
                    strokeWidth={1.5}
                    dot={{ r: 2 }}
                    activeDot={{ r: 5 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="Trend"
                    stroke={CHART_COLORS.weightAvg}
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
              <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">
                Weight per {periodWord(archiveViewMode)}
              </p>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={trendChartData} margin={{ top: 8, right: 28, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="period" stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} tickMargin={8} />
                  <YAxis
                    stroke={CHART_COLORS.axis}
                    tick={{ fontSize: 11 }}
                    tickMargin={10}
                    width={46}
                    domain={weightAxis.domain}
                    ticks={weightAxis.ticks}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="Weight"
                    stroke={CHART_COLORS.weight}
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
              <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">
                Avg Deficit per {periodWord(archiveViewMode)}
              </p>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={trendChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="period" stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} tickMargin={8} />
                  <YAxis stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Deficit" fill={CHART_COLORS.deficit} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">
              Avg Burn vs Eat per {periodWord(archiveViewMode)}
            </p>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={trendChartData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="period" stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} tickMargin={8} />
                <YAxis stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Burn" fill={CHART_COLORS.burn} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Eat" fill={CHART_COLORS.eat} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </>
  );
}
