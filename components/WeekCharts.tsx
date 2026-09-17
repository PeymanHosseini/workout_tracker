import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend } from 'recharts';
import { CHART_COLORS, TOOLTIP_STYLE } from '../lib/constants';
import { fmt, toNum } from '../lib/calc';
import { useT } from '../lib/i18n-context';
import type { DayRow, WeekSummary } from '../lib/types';

/** The current week's day-by-day charts and macro averages. Lives on the Trends tab. */
export function WeekCharts({ week, summary }: { week: DayRow[]; summary: WeekSummary }) {
  const { t } = useT();

  const dailyChartData = useMemo(
    () =>
      week.map((row) => ({
        day: t(`day.${row.day}`).slice(0, 3),
        Burn: toNum(row.burn),
        Eat: toNum(row.eat),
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

  const macros = [
    { label: t('kpi.avgCarbs'), value: summary.carb, color: CHART_COLORS.carb },
    { label: t('kpi.avgFat'), value: summary.fat, color: CHART_COLORS.fat },
    { label: t('kpi.avgProtein'), value: summary.protein, color: CHART_COLORS.protein },
  ];

  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold uppercase tracking-widest text-zinc-500">{t('week.thisWeek')}</h2>

      <div className="grid grid-cols-3 gap-3">
        {macros.map((m) => (
          <div
            key={m.label}
            className="surface p-4"
          >
            <div className="mb-1 flex items-center gap-2 text-xs text-zinc-500">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color }} aria-hidden />
              {m.label}
            </div>
            <p className="text-2xl font-semibold tabular-nums">
              {fmt(m.value)}
              <span className="ml-1 text-sm font-normal text-zinc-500">g</span>
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="surface p-5">
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">{t('week.burnVsEat')}</p>
          <ResponsiveContainer width="100%" height={220}>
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

        <div className="surface p-5">
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">{t('week.dailyMacros')}</p>
          <ResponsiveContainer width="100%" height={220}>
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
    </section>
  );
}
