import type { DayRow, Goal, Language, ThemeMode, WeekStartDay } from './types';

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
