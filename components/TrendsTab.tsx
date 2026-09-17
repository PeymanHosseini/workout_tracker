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
import { useT } from '../lib/i18n-context';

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
  const { t } = useT();
  const unit = archiveViewMode === 'weekly' ? t('trends.unitWeek') : t('trends.unitMonth');
  // Did the deficit predict the scale? Positive when you lost less than the deficit implies.
  const reconciliation =
    trendStats.weightDelta !== null ? trendStats.expectedLossKg - -trendStats.weightDelta : null;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">{t('trends.title')}</h1>
          <p className="mt-0.5 text-sm text-zinc-500">
            {t('trends.subtitle', {
              periods: trendStats.periodsTracked,
              unit: archiveViewMode === 'weekly' ? t('trends.weeks') : t('trends.months'),
              days: trendStats.daysTracked,
            })}
          </p>
        </div>
        <div className="inline-flex overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => onSetViewMode('weekly')}
            className={`px-3 py-1.5 text-xs ${archiveViewMode === 'weekly' ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'}`}
          >
            {t('trends.weeklyCharts')}
          </button>
          <button
            type="button"
            onClick={() => onSetViewMode('monthly')}
            className={`px-3 py-1.5 text-xs ${archiveViewMode === 'monthly' ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'}`}
          >
            {t('trends.monthlyCharts')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard
          label={archiveViewMode === 'weekly' ? t('trends.weeksTracked') : t('trends.monthsTracked')}
          value={String(trendStats.periodsTracked)}
        />
        <KpiCard
          label={t('trends.streak')}
          value={String(trendStats.streak)}
          unit={trendStats.streak === 1 ? t('trends.streakDay') : t('trends.streakDays')}
          hint={t('trends.streakHint', { days: trendStats.daysTracked })}
        />
        <KpiCard
          label={t('trends.avgDailyDeficit')}
          value={fmt(trendStats.avgDailyDeficit)}
          unit="kcal"
          color={defColor(trendStats.avgDailyDeficit)}
        />
        <KpiCard
          label={t('trends.totalWeightChange')}
          value={fmtSigned(trendStats.weightDelta, 1)}
          unit="kg"
          color={
            trendStats.weightDelta === null ? '' : trendStats.weightDelta <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard label={t('trends.avgDailyBurn')} value={fmt(trendStats.avgDailyBurn)} unit="kcal" />
        <KpiCard label={t('trends.avgDailyEat')} value={fmt(trendStats.avgDailyEat)} unit="kcal" />
        <KpiCard
          label={t('trends.estFatLoss')}
          value={fmt(trendStats.expectedLossKg, 1)}
          unit="kg"
          color={trendStats.expectedLossKg > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}
          hint={t('trends.estFatLossHint')}
        />
        <KpiCard
          label={t('trends.predictedVsActual')}
          value={reconciliation === null ? '—' : fmtSigned(reconciliation, 1)}
          unit="kg"
          hint={reconciliation === null ? t('trends.needTwoWeighIns') : t('trends.predictedVsActualHint')}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard
          label={t('trends.tdee')}
          value={fmt(trendStats.tdee)}
          unit="kcal"
          hint={
            trendStats.tdee === null
              ? t('trends.tdeeNeedsData')
              : t('trends.tdeeHint', { days: trendStats.tdeeDays })
          }
        />
        <KpiCard
          label={t('trends.realDeficit')}
          value={fmt(trendStats.tdeeDeficit)}
          unit="kcal"
          color={defColor(trendStats.tdeeDeficit)}
          hint={t('trends.realDeficitHint')}
        />
      </div>

      {!hasPeriods && (
        <EmptyState icon="📈" title={t('trends.empty')} hint={t('trends.emptyHint')} />
      )}

      {hasPeriods && (
        <div className="space-y-4">
          {dailyWeightData.length > 0 && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
              <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">
                {t('trends.weightAndTrend')}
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
                    name={t('trends.seriesWeight')}
                    stroke={CHART_COLORS.weight}
                    strokeWidth={1.5}
                    dot={{ r: 2 }}
                    activeDot={{ r: 5 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="Trend"
                    name={t('trends.seriesTrend')}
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
                {t('trends.weightPer', { unit })}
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
                    name={t('trends.seriesWeight')}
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
                {t('trends.deficitPer', { unit })}
              </p>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={trendChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="period" stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} tickMargin={8} />
                  <YAxis stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Deficit" name={t('kpi.deficit')} fill={CHART_COLORS.deficit} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">
              {t('trends.burnVsEatPer', { unit })}
            </p>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={trendChartData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="period" stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} tickMargin={8} />
                <YAxis stroke={CHART_COLORS.axis} tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Burn" name={t('kpi.avgBurn')} fill={CHART_COLORS.burn} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Eat" name={t('kpi.eat')} fill={CHART_COLORS.eat} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </>
  );
}
