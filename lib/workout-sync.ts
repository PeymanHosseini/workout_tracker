import { NOTES_MAX, REST_OPTIONS, SET_KINDS, TARGET_SETS } from './constants';
import type { Exercise, Routine, RoutineExercise, SetKind, Workout } from './types';

/**
 * Pure mapping between workout database rows and app types — no client, so it's testable.
 * Mirrors `sync.ts` for the tracker data.
 */

export type ExerciseRow = {
  id: string;
  name: string;
  muscle_group: string | null;
  equipment: string | null;
  catalog_id: string | null;
  archived_at: string | null;
};

export type RoutineExerciseRow = {
  id: string;
  exercise_id: string;
  position: number;
  target_sets: number;
  rest_seconds: number | null;
  notes: string | null;
};

export type RoutineRow = {
  id: string;
  name: string;
  notes: string | null;
  position: number;
  created_at: string;
  routine_exercises: RoutineExerciseRow[] | null;
};

/** Arguments of the `save_routine` database function. */
export type SaveRoutineArgs = {
  p_id: string;
  p_name: string;
  p_notes: string;
  p_position: number;
  p_exercises: Array<{ exercise_id: string; target_sets: number; rest_seconds: number | null; notes: string }>;
};

export function rowToExercise(row: ExerciseRow): Exercise {
  return {
    id: row.id,
    name: row.name,
    muscleGroup: row.muscle_group,
    equipment: row.equipment,
    catalogId: row.catalog_id ?? null,
    archivedAt: row.archived_at,
  };
}

export function rowToRoutine(row: RoutineRow): Routine {
  const exercises: RoutineExercise[] = [...(row.routine_exercises ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((e) => ({
      id: e.id,
      exerciseId: e.exercise_id,
      targetSets: e.target_sets,
      restSeconds: e.rest_seconds,
      notes: e.notes ?? '',
    }));
  return { id: row.id, name: row.name, notes: row.notes ?? '', exercises };
}

/** Routines in the order the user sees them: by position, then oldest first. */
export function sortRoutineRows(rows: RoutineRow[]): RoutineRow[] {
  return [...rows].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
}

const clampSets = (n: number) =>
  Math.min(TARGET_SETS.max, Math.max(TARGET_SETS.min, Math.round(Number.isFinite(n) ? n : TARGET_SETS.initial)));

/** Build the `save_routine` call, clamping anything the database would refuse. */
export function routineToArgs(routine: Routine, position: number): SaveRoutineArgs {
  return {
    p_id: routine.id,
    p_name: routine.name.trim(),
    p_notes: routine.notes.slice(0, NOTES_MAX),
    p_position: position,
    p_exercises: routine.exercises.map((e) => ({
      exercise_id: e.exerciseId,
      target_sets: clampSets(e.targetSets),
      rest_seconds: REST_OPTIONS.includes(e.restSeconds) ? e.restSeconds : null,
      notes: e.notes.slice(0, NOTES_MAX),
    })),
  };
}

export type WorkoutRow = {
  id: string;
  routine_id: string | null;
  name: string;
  started_at: string;
  finished_at: string | null;
  notes: string | null;
  workout_exercises:
    | Array<{
        id: string;
        exercise_id: string;
        position: number;
        notes: string | null;
        rest_seconds: number | null;
        workout_sets:
          | Array<{
              id: string;
              position: number;
              kind: string;
              weight_kg: number | string | null;
              reps: number | null;
              completed: boolean;
            }>
          | null;
      }>
    | null;
};

/** numeric comes back from PostgREST as a number (or a string for big values); NULL stays blank. */
const numText = (value: number | string | null) => (value === null || value === '' ? '' : String(Number(value)));

export function rowToWorkout(row: WorkoutRow): Workout {
  return {
    id: row.id,
    routineId: row.routine_id,
    name: row.name,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    notes: row.notes ?? '',
    exercises: [...(row.workout_exercises ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((e) => ({
        id: e.id,
        exerciseId: e.exercise_id,
        notes: e.notes ?? '',
        restSeconds: e.rest_seconds,
        sets: [...(e.workout_sets ?? [])]
          .sort((a, b) => a.position - b.position)
          .map((s) => ({
            id: s.id,
            kind: SET_KINDS.includes(s.kind as SetKind) ? (s.kind as SetKind) : 'normal',
            weightKg: numText(s.weight_kg),
            reps: numText(s.reps),
            completed: s.completed,
          })),
      })),
  };
}
