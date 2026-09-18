import React from 'react';
import { useT } from '../lib/i18n-context';

export function KpiCard({
  label,
  value,
  unit,
  color,
  hint,
}: {
  label: string;
  value: string;
  unit?: string;
  color?: string;
  hint?: string;
}) {
  return (
    <div className="surface p-4" title={hint}>
      <div className="mb-1 text-xs font-medium uppercase tracking-widest text-zinc-500">{label}</div>
      <div className={`text-3xl font-bold tabular-nums ${color ?? 'text-zinc-900 dark:text-zinc-100'}`}>
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-zinc-500">{unit}</span>}
      </div>
      {hint && <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-600">{hint}</div>}
    </div>
  );
}

export function Btn({
  children,
  onClick,
  variant = 'default',
  size = 'md',
  className = '',
  type = 'button',
  disabled = false,
  title,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'default' | 'primary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
  className?: string;
  type?: 'button' | 'submit';
  disabled?: boolean;
  title?: string;
}) {
  const base =
    'inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40';
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm' };
  const variants = {
    default: 'border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700',
    primary: 'border-blue-600 bg-blue-600 text-white hover:bg-blue-500',
    danger: 'border-zinc-300 dark:border-zinc-700 bg-transparent text-red-600 dark:text-red-400 hover:border-red-400 dark:hover:border-red-800 hover:bg-red-100 dark:hover:bg-red-950',
    ghost: 'border-transparent bg-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100',
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Toast({ message, visible }: { message: string; visible: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom))] right-6 z-50 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-50 shadow-xl dark:bg-zinc-100 dark:text-zinc-900 transition-all duration-300 ${
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'
      }`}
    >
      {message}
    </div>
  );
}

/** Nudge shown when the only copy of the data is getting old. */
export function BackupNotice({ days, onExport }: { days: number | null; onExport: () => void }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3">
      <p className="text-sm text-amber-800 dark:text-amber-200/90">
        {days === null ? t('backup.never') : t('backup.stale', { days })}
      </p>
      <Btn size="sm" onClick={onExport}>
        {t('backup.action')}
      </Btn>
    </div>
  );
}

/** Placeholder shown while the user's data loads — shaped like the home screen, no text. */
export function AppSkeleton() {
  const block = 'surface animate-pulse';
  return (
    // Fades in only if loading takes a moment, so a fast load doesn't flash it.
    <div aria-busy="true" aria-live="polite" className="mx-auto w-full max-w-3xl space-y-5 animate-[fade-in_200ms_150ms_both]">
      <div className={`${block} h-32`} />
      <div className={`${block} h-80`} />
      <div className={`${block} h-36`} />
    </div>
  );
}

export function EmptyState({ icon, title, hint }: { icon: string; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center py-20 text-center text-zinc-500 dark:text-zinc-600">
      <p className="mb-4 text-4xl">{icon}</p>
      <p className="font-semibold text-zinc-600 dark:text-zinc-400">{title}</p>
      <p className="mt-1 text-sm">{hint}</p>
    </div>
  );
}
