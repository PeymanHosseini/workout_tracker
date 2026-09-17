export type WeekStartDay =
  | 'Sunday'
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export type ArchiveViewMode = 'weekly' | 'monthly';

/** 'system' follows the device setting. */
export type ThemeMode = 'system' | 'light' | 'dark';

export type Language = 'en' | 'de' | 'es' | 'tr';

export type DayRow = {
  day: WeekStartDay;
  date: string;
  burn: string;
  eat: string;
  protein: string;
  carb: string;
  fat: string;
  weight: string;
};

/** Editable values of a day (everything except its identity: day name + date). */
export type DayPatch = Partial<Omit<DayRow, 'day' | 'date'>>;

/** Where a calendar day's data lives, so an edit can be written back to the right place. */
export type DaySource =
  | { kind: 'live'; index: number }
  | { kind: 'archived'; weekId: string; index: number };

/** One cell of the swipeable calendar. `row`/`source` are null for a day that was never tracked. */
export type CalendarDay = {
  date: string;
  day: WeekStartDay;
  row: DayRow | null;
  source: DaySource | null;
};

export type ArchivedWeek = {
  id: string;
  weekStartDay: WeekStartDay;
  weekStart: string;
  weekEnd: string;
  avgBurn: number | null;
  avgEat: number | null;
  avgDeficit: number | null;
  avgProtein: number | null;
  avgCarb: number | null;
  avgFat: number | null;
  /** Average of all weigh-ins recorded in the week (was `sundayWeight`). */
  avgWeight: number | null;
  days: DayRow[];
  archivedAt: string;
};

export type DisplayPeriod = {
  id: string;
  mode: ArchiveViewMode;
  label: string;
  subLabel: string;
  periodStart: string;
  periodEnd: string;
  avgBurn: number | null;
  avgEat: number | null;
  avgDeficit: number | null;
  avgProtein: number | null;
  avgCarb: number | null;
  avgFat: number | null;
  weight: number | null;
  days: DayRow[];
  sourceIds: string[];
};

/** Cut goal. Raw input strings, like DayRow — blank means "not set". */
export type Goal = {
  targetWeight: string;
  /** Intended loss in kg per week, e.g. '0.5'. */
  weeklyRate: string;
};

export type GoalProgress = {
  target: number | null;
  /** Smoothed current weight (7-day moving average), not the last raw weigh-in. */
  current: number | null;
  start: number | null;
  /** kg still to lose (negative once past the target). */
  toGo: number | null;
  /** Measured change per week — negative while losing. */
  ratePerWeek: number | null;
  targetRate: number | null;
  weeksLeft: number | null;
  etaDate: string | null;
  /** 0-100 along start → target. */
  percent: number | null;
  onTrack: boolean | null;
};

export type TdeeEstimate = {
  /** Estimated maintenance calories, or null until there's enough data. */
  tdee: number | null;
  /** Days of intake the estimate is based on. */
  days: number;
  avgEat: number | null;
  kgPerWeek: number | null;
};

export type StoredData = {
  goal?: Goal;
  theme?: ThemeMode;
  language?: Language;
  /** ISO timestamp of the last full export, for the backup reminder. */
  lastBackupAt?: string;
  weekStartDay?: WeekStartDay;
  archiveViewMode?: ArchiveViewMode;
  week?: DayRow[];
  history?: ArchivedWeek[];
};

export type Tab = 'week' | 'archive' | 'trends';

export type WeekSummary = {
  burn: number | null;
  eat: number | null;
  deficit: number | null;
  protein: number | null;
  carb: number | null;
  fat: number | null;
  weight: number | null;
};
