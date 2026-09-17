import type { SupabaseClient } from '@supabase/supabase-js';
import { groupPreviousSets, type workoutToSave } from './calc';
import type { Exercise, LastPerformance, Routine, Workout } from './types';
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

export type NewExercise = Pick<Exercise, 'name' | 'muscleGroup' | 'equipment'>;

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
  /**
   * Delete an exercise nothing uses yet; one that a routine or workout refers to is hidden
   * instead, so history keeps its name.
   */
  removeExercise(id: string): Promise<'deleted' | 'hidden'>;
  /** Create or replace a routine with its exercise list, atomically. */
  saveRoutine(routine: Routine, position: number): Promise<void>;
  deleteRoutine(id: string): Promise<void>;
  /** Save a finished workout. Safe to retry: the same id replaces, never duplicates. */
  saveWorkout(payload: WorkoutPayload): Promise<void>;
  /** For each exercise, the completed sets from the last finished workout that had it. */
  lastPerformance(exerciseIds: string[]): Promise<Record<string, LastPerformance>>;
  /** Finished workouts, newest first; pass the oldest `startedAt` seen to get the next page. */
  listWorkouts(options: { before?: string; limit: number }): Promise<Workout[]>;
  deleteWorkout(id: string): Promise<void>;
}

export type WorkoutPayload = NonNullable<ReturnType<typeof workoutToSave>>;

const EXERCISE_COLUMNS = 'id, name, muscle_group, equipment, archived_at';
const WORKOUT_COLUMNS =
  'id, routine_id, name, started_at, finished_at, notes, workout_exercises (id, exercise_id, position, notes, workout_sets (id, position, kind, weight_kg, reps, completed))';

/** Postgres "foreign_key_violation": the row is still referenced. */
const STILL_REFERENCED = '23503';

export function createSupabaseWorkoutStore(client: SupabaseClient, userId: string): WorkoutStore {
  return {
    async load() {
      const [exercises, routines] = await Promise.all([
        client.from('exercises').select(EXERCISE_COLUMNS).eq('user_id', userId).order('name'),
        client
          .from('routines')
          .select(
            'id, name, notes, position, created_at, routine_exercises (id, exercise_id, position, target_sets, rest_seconds, notes)',
          )
          .eq('user_id', userId),
      ]);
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

    async removeExercise(id) {
      const removed = await client.from('exercises').delete().eq('user_id', userId).eq('id', id);
      if (!removed.error) return 'deleted';
      if (removed.error.code !== STILL_REFERENCED) throw new Error(removed.error.message);

      const now = new Date().toISOString();
      const hidden = await client
        .from('exercises')
        .update({ archived_at: now, updated_at: now })
        .eq('user_id', userId)
        .eq('id', id);
      if (hidden.error) throw new Error(hidden.error.message);
      return 'hidden';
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
      if (error) throw new Error(error.message);
    },

    async lastPerformance(exerciseIds) {
      if (!exerciseIds.length) return {};
      const { data, error } = await client.rpc('last_performance', { p_exercise_ids: exerciseIds });
      if (error) throw new Error(error.message);
      return groupPreviousSets((data as Parameters<typeof groupPreviousSets>[0]) ?? []);
    },

    async listWorkouts({ before, limit }) {
      let query = client
        .from('workouts')
        .select(WORKOUT_COLUMNS)
        .eq('user_id', userId)
        .not('finished_at', 'is', null)
        .order('started_at', { ascending: false })
        .limit(limit);
      if (before) query = query.lt('started_at', before);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return ((data as WorkoutRow[]) ?? []).map(rowToWorkout);
    },

    async deleteWorkout(id) {
      const { error } = await client.from('workouts').delete().eq('user_id', userId).eq('id', id);
      if (error) throw new Error(error.message);
    },
  };
}
