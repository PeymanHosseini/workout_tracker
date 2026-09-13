export type WeekStartDay =
  | 'Sunday'
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export type ArchiveViewMode = 'weekly' | 'monthly';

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

export type StoredData = {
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
