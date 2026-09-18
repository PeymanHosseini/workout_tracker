import type { SupabaseClient } from '@supabase/supabase-js';
import { groupPreviousSets, type workoutToSave, type workoutToSync } from './calc';
import type { Exercise, LastPerformance, Routine, Workout } from './types';
import { withTimeout } from './with-timeout';
import {
  rowToExercise,
  rowToRoutine,
  rowToWorkout,
  routineToArgs,
  sortRoutineRows,
  type ExerciseRow,
  type RoutineRow,
  type WorkoutRow,
} from './workout-sync';

export type NewExercise = Pick<Exercise, 'name' | 'muscleGroup' | 'equipment' | 'catalogId'>;

/**
 * Persistence for exercises and routines. Unlike the tracker store, which saves a whole
 * snapshot, each method is one change: these are edited one at a time, behind a Save button.
 * (Offline support comes later — for now a failed call rejects and the caller says so.)
 */
export interface WorkoutStore {
  load(): Promise<{ exercises: Exercise[]; routines: Routine[] }>;
  createExercise(input: NewExercise): Promise<Exercise>;
  /** Bring a hidden exercise back. */
  restoreExercise(id: string): Promise<void>;
  /** Create or replace a routine with its exercise list, atomically. */
  saveRoutine(routine: Routine, position: number): Promise<void>;
  deleteRoutine(id: string): Promise<void>;
  /** Save a workout — finished, or in progress so another device can resume it. Retry-safe. */
  saveWorkout(payload: WorkoutPayload): Promise<void>;
  /** The workout in progress on the account, if any. */
  loadActiveWorkout(): Promise<Workout | null>;
  /** For each exercise, the completed sets from the last finished workout that had it. */
  lastPerformance(exerciseIds: string[], before?: string): Promise<Record<string, LastPerformance>>;
  /** Finished workouts, newest first. */
  listWorkouts(options: { limit: number }): Promise<Workout[]>;
  deleteWorkout(id: string): Promise<void>;
}

export type WorkoutPayload = NonNullable<ReturnType<typeof workoutToSave>> | ReturnType<typeof workoutToSync>;

/** Carries the Postgres error code, so callers can tell a conflict from a dropped connection. */
export class WorkoutStoreError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'WorkoutStoreError';
  }
}

/** Another device already has a workout in progress (the one-unfinished-workout index). */
export const CONFLICT = '23505';

const EXERCISE_COLUMNS = 'id, name, muscle_group, equipment, catalog_id, archived_at';
const WORKOUT_COLUMNS =
  'id, routine_id, name, started_at, finished_at, notes, workout_exercises (id, exercise_id, position, notes, rest_seconds, workout_sets (id, position, kind, weight_kg, reps, completed))';

export function createSupabaseWorkoutStore(client: SupabaseClient, userId: string): WorkoutStore {
  return {
    async load() {
      const [exercises, routines] = await withTimeout(
        Promise.all([
          client.from('exercises').select(EXERCISE_COLUMNS).eq('user_id', userId).order('name'),
          client
            .from('routines')
            .select(
              'id, name, notes, position, created_at, routine_exercises (id, exercise_id, position, target_sets, rest_seconds, notes)',
            )
            .eq('user_id', userId),
        ]),
        'workout library',
      );
      const failure = exercises.error ?? routines.error;
      if (failure) throw new Error(failure.message);

      return {
        exercises: ((exercises.data as ExerciseRow[]) ?? []).map(rowToExercise),
        routines: sortRoutineRows((routines.data as RoutineRow[]) ?? []).map(rowToRoutine),
      };
    },

    async createExercise(input) {
      const { data, error } = await client
        .from('exercises')
        .insert({
          user_id: userId,
          name: input.name,
          muscle_group: input.muscleGroup,
          equipment: input.equipment,
          catalog_id: input.catalogId,
        })
        .select(EXERCISE_COLUMNS)
        .single();
      if (error) throw new Error(error.message);
      return rowToExercise(data as ExerciseRow);
    },

    async restoreExercise(id) {
      const { error } = await client
        .from('exercises')
        .update({ archived_at: null, updated_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('id', id);
      if (error) throw new Error(error.message);
    },

    async saveRoutine(routine, position) {
      const { error } = await client.rpc('save_routine', routineToArgs(routine, position));
      if (error) throw new Error(error.message);
    },

    async deleteRoutine(id) {
      const { error } = await client.from('routines').delete().eq('user_id', userId).eq('id', id);
      if (error) throw new Error(error.message);
    },

    async saveWorkout(payload) {
      const { error } = await client.rpc('save_workout', { p_workout: payload });
      if (error) throw new WorkoutStoreError(error.message, error.code);
    },

    async loadActiveWorkout() {
      const { data, error } = await withTimeout(
        Promise.resolve(
          client
            .from('workouts')
            .select(WORKOUT_COLUMNS)
            .eq('user_id', userId)
            .is('finished_at', null)
            .order('started_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ),
        'workout in progress',
      );
      if (error) throw new WorkoutStoreError(error.message, error.code);
      return data ? rowToWorkout(data as WorkoutRow) : null;
    },

    async lastPerformance(exerciseIds, before) {
      if (!exerciseIds.length) return {};
      const { data, error } = await withTimeout(
        Promise.resolve(client.rpc('last_performance', { p_exercise_ids: exerciseIds, p_before: before ?? null })),
        'previous sets',
      );
      if (error) throw new Error(error.message);
      return groupPreviousSets((data as Parameters<typeof groupPreviousSets>[0]) ?? []);
    },

    async listWorkouts({ limit }) {
      const { data, error } = await withTimeout(
        Promise.resolve(
          client
            .from('workouts')
            .select(WORKOUT_COLUMNS)
            .eq('user_id', userId)
            .not('finished_at', 'is', null)
            .order('started_at', { ascending: false })
            .limit(limit),
        ),
        'workouts',
      );
      if (error) throw new Error(error.message);
      return ((data as WorkoutRow[]) ?? []).map(rowToWorkout);
    },

    async deleteWorkout(id) {
      const { error } = await client.from('workouts').delete().eq('user_id', userId).eq('id', id);
      if (error) throw new Error(error.message);
    },
  };
}
