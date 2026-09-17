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

export type Tab = 'week' | 'workout' | 'progress';

export type WeekSummary = {
  burn: number | null;
  eat: number | null;
  deficit: number | null;
  protein: number | null;
  carb: number | null;
  fat: number | null;
  weight: number | null;
};

// ── Workouts ──────────────────────────────────────────────────────────────
// Mirror supabase/migrations/20260917140000_workouts.sql. Numbers are raw input strings, like
// DayRow: blank = not logged, never 0.

export type SetKind = 'normal' | 'warmup' | 'drop' | 'failure';

export type Exercise = {
  id: string;
  name: string;
  muscleGroup: string | null;
  equipment: string | null;
  /** free-exercise-db id, for the picture; null for a custom exercise. */
  catalogId: string | null;
  /** Set when hidden from pickers; past workouts still reference it. */
  archivedAt: string | null;
};

export type RoutineExercise = {
  id: string;
  exerciseId: string;
  targetSets: number;
  restSeconds: number | null;
  notes: string;
};

export type Routine = {
  id: string;
  name: string;
  notes: string;
  /** In display order. */
  exercises: RoutineExercise[];
};

export type WorkoutSet = {
  id: string;
  kind: SetKind;
  weightKg: string;
  reps: string;
  completed: boolean;
};

export type WorkoutExercise = {
  id: string;
  exerciseId: string;
  notes: string;
  /** Rest timer after each set, in seconds (null = no timer). Device-only; not stored. */
  restSeconds: number | null;
  sets: WorkoutSet[];
};

export type Workout = {
  id: string;
  /** The routine it was started from; null once that routine is deleted. */
  routineId: string | null;
  /** Copied from the routine at start, so later renames don't rewrite history. */
  name: string;
  startedAt: string;
  /** null while the workout is in progress. */
  finishedAt: string | null;
  notes: string;
  exercises: WorkoutExercise[];
};

/** A set as last performed, shown as "Previous" and offered when a blank set is ticked. */
export type PreviousSet = { weightKg: number | null; reps: number | null };

/** An exercise's completed sets from the last finished workout that had it. */
export type LastPerformance = { finishedAt: string; sets: PreviousSet[] };

/** Finished workouts that started in one week (by the user's week start), newest first. */
export type WorkoutWeek = { start: string; end: string; workouts: Workout[] };

/**
 * The workout being logged, kept on the device until it's saved. `finishedAt` set means Finish
 * was pressed and the upload is still pending.
 */
export type WorkoutSession = {
  workout: Workout;
  /** Logged for an earlier day: no live clock, the duration is chosen instead. */
  backdated: boolean;
  /** Minutes the workout took; only used (and asked for) when backdated. */
  durationMinutes: number;
  /** Epoch ms when the running rest timer ends; null when no timer runs. */
  restEndsAt: number | null;
  /** Length of the running rest timer, for its progress bar. */
  restTotal: number;
};

// ── Training progress ─────────────────────────────────────────────────────

export type TrainingTotals = { workouts: number; sets: number; volume: number; durationMs: number };

export type TrainingWeek = { start: string; workouts: number; sets: number; volume: number };

export type MuscleStat = {
  /** A MUSCLE_GROUPS key; exercises without one count as 'other'. */
  group: string;
  /** Workouts that trained this group at least once. */
  sessions: number;
  sets: number;
  volume: number;
  /** Start of the most recent workout that trained it. */
  lastTrained: string;
  exercises: Array<{ exerciseId: string; sessions: number; sets: number }>;
};

/** One workout's result for one exercise. Numbers are null when nothing was logged. */
export type ExercisePoint = {
  startedAt: string;
  topWeight: number | null;
  /** Estimated one-rep max of the best set (Epley). */
  e1rm: number | null;
  volume: number;
  sets: number;
  reps: number;
};
