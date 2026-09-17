import type { DayRow, Goal, Language, SetKind, ThemeMode, WeekStartDay } from './types';

export const STORAGE_KEY = 'cut-tracker-v5';

/** kcal in one kg of body fat — used to convert an energy deficit into expected fat loss. */
export const KCAL_PER_KG = 7700;

/** Calendar order, Monday first. Any rotation works — `getOrderedDays` treats it as a cycle. */
export const ALL_DAYS: WeekStartDay[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const DEFAULT_GOAL: Goal = { targetWeight: '', weeklyRate: '0.5' };

export const DEFAULT_THEME: ThemeMode = 'system';
export const DEFAULT_LANGUAGE: Language = 'en';

export const THEMES: ThemeMode[] = ['system', 'light', 'dark'];

export const LANGUAGES: Array<{ code: Language; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'es', label: 'Español' },
  { code: 'tr', label: 'Türkçe' },
];

export const DEFAULT_WEEK_START: WeekStartDay = 'Monday';

/** Entry order of the numeric inputs on the Week tab (also drives its table headers). */
/** Indexed by `Date.getDay()` (0 = Sunday), unlike the Monday-first ALL_DAYS. */
export const DAYS_BY_JS_INDEX: WeekStartDay[] = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** Limits for a typed number. Mirrors the check constraints in supabase/migrations. */
export type NumberRule = { min: number; max: number; decimals: number };

export const FIELD_RULES: Record<'burn' | 'eat' | 'protein' | 'carb' | 'fat' | 'weight', NumberRule> = {
  burn: { min: 0, max: 20000, decimals: 0 },
  eat: { min: 0, max: 20000, decimals: 0 },
  protein: { min: 0, max: 2000, decimals: 0 },
  carb: { min: 0, max: 2000, decimals: 0 },
  fat: { min: 0, max: 2000, decimals: 0 },
  weight: { min: 20, max: 400, decimals: 2 },
};

/** Goal inputs: profiles.goal_target_weight is numeric(5,2), goal_weekly_rate numeric(4,2). */
export const GOAL_RULES: Record<'targetWeight' | 'weeklyRate', NumberRule> = {
  targetWeight: { min: 20, max: 400, decimals: 2 },
  weeklyRate: { min: 0, max: 5, decimals: 2 },
};

/** Set inputs: workout_sets.weight_kg is numeric(6,2), reps a smallint. */
export const SET_RULES: Record<'weightKg' | 'reps', NumberRule> = {
  weightKg: { min: 0, max: 1000, decimals: 2 },
  reps: { min: 0, max: 1000, decimals: 0 },
};

export const SET_KINDS: SetKind[] = ['normal', 'warmup', 'drop', 'failure'];

export const NUMERIC_FIELDS: Array<keyof Pick<DayRow, 'burn' | 'eat' | 'protein' | 'carb' | 'fat'>> = [
  'burn',
  'eat',
  'carb',
  'fat',
  'protein',
];

export const CHART_COLORS = {
  burn: '#60a5fa',
  eat: '#34d399',
  deficit: '#fb7185',
  protein: '#a78bfa',
  carb: '#fbbf24',
  fat: '#f97316',
  weight: '#fb7185',
  weightAvg: '#fbbf24',
  /** Weight chart: raw weigh-ins vs the 7-day trend (validated pair, stepped per theme). */
  weighIn: 'var(--chart-weight)',
  trend: 'var(--chart-trend)',
  grid: 'var(--chart-grid)',
  axis: 'var(--chart-axis)',
};

export const TOOLTIP_STYLE = {
  backgroundColor: 'var(--tooltip-bg)',
  border: '1px solid var(--tooltip-border)',
  borderRadius: '8px',
  fontSize: '12px',
  color: 'var(--tooltip-text)',
};
