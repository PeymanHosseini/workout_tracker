import { useState } from 'react';
import { fmt, fmtDate, fmtSigned } from '../lib/calc';
import type { Goal, GoalProgress } from '../lib/types';
import { useT } from '../lib/i18n-context';
import { Btn } from './ui';

const inputClass =
  'w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30';

export function GoalCard({
  goal,
  progress,
  onChange,
}: {
  goal: Goal;
  progress: GoalProgress;
  onChange: (goal: Goal) => void;
}) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const hasGoal = progress.target !== null;

  if (editing || !hasGoal) {
    return (
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">{t('goal.title')}</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block w-36">
            <span className="mb-1 block text-[11px] uppercase tracking-widest text-zinc-500">{t('goal.targetWeight')}</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min={0}
              value={goal.targetWeight}
              onChange={(e) => onChange({ ...goal, targetWeight: e.target.value })}
              placeholder="—"
              className={inputClass}
            />
          </label>
          <label className="block w-36">
            <span className="mb-1 block text-[11px] uppercase tracking-widest text-zinc-500">{t('goal.weeklyRate')}</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min={0}
              value={goal.weeklyRate}
              onChange={(e) => onChange({ ...goal, weeklyRate: e.target.value })}
              placeholder="0.5"
              className={inputClass}
            />
          </label>
          {hasGoal && (
            <Btn size="sm" onClick={() => setEditing(false)}>
              {t('goal.done')}
            </Btn>
          )}
        </div>
        {!hasGoal && (
          <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-600">
            {t('goal.prompt')}
          </p>
        )}
      </div>
    );
  }

  const { toGo, percent, ratePerWeek, targetRate, etaDate, current, onTrack } = progress;
  const reached = toGo !== null && toGo <= 0;

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">{t('goal.title')}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {reached ? t('goal.reached') : t('goal.toGo', { kg: fmt(toGo, 1) })}
            <span className="ml-2 text-sm font-normal text-zinc-500">
              {t('goal.target', { kg: fmt(progress.target, 1) })}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onTrack !== null && !reached && (
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                onTrack ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400' : 'bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400'
              }`}
            >
              {onTrack ? t('goal.onTrack') : t('goal.behind')}
            </span>
          )}
          <Btn size="sm" variant="ghost" onClick={() => setEditing(true)}>
            {t('goal.edit')}
          </Btn>
        </div>
      </div>

      {percent !== null && (
        <div className="mb-3 h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
        </div>
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-500">
        <span>
          {t('goal.now')}{' '}
          <span className="font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">{fmt(current, 1)} kg</span>{' '}
          {t('goal.trend')}
        </span>
        <span>
          {t('goal.rate')}{' '}
          <span className="font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
            {ratePerWeek === null
              ? t('goal.needsWeighIns')
              : `${fmtSigned(ratePerWeek, 2)} ${t('goal.perWeek')}`}
          </span>
          {targetRate !== null && ratePerWeek !== null && ` · target −${fmt(targetRate, 1)}`}
        </span>
        {etaDate && (
          <span>
            {t('goal.atThisRate')} <span className="font-semibold text-zinc-700 dark:text-zinc-300">{fmtDate(etaDate)}</span>
          </span>
        )}
      </div>
    </div>
  );
}
