'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Exercise, Routine } from './types';
import type { NewExercise, WorkoutStore } from './workout-store';

type Status = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Exercises and routines for the Workout tab. Loaded the first time the tab is opened (most
 * visits are for logging food, so the Week screen shouldn't wait on it) and then kept, so
 * switching tabs doesn't reload.
 *
 * Writes are confirmed before the screen changes: the store rejects on failure and the state is
 * left as it was, so nothing on screen claims to be saved when it isn't.
 */
export function useWorkoutLibrary(store: WorkoutStore | undefined, active: boolean) {
  const [status, setStatus] = useState<Status>('idle');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const loading = useRef(false);

  const reload = useCallback(async () => {
    if (!store || loading.current) return;
    loading.current = true;
    setStatus('loading');
    try {
      const data = await store.load();
      setExercises(data.exercises);
      setRoutines(data.routines);
      setStatus('ready');
    } catch {
      setStatus('error');
    } finally {
      loading.current = false;
    }
  }, [store]);

  useEffect(() => {
    if (active && status === 'idle') void reload();
  }, [active, status, reload]);

  const createExercise = useCallback(
    async (input: NewExercise) => {
      if (!store) throw new Error('No workout store');
      const created = await store.createExercise(input);
      setExercises((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      return created;
    },
    [store],
  );

  const restoreExercise = useCallback(
    async (id: string) => {
      if (!store) throw new Error('No workout store');
      await store.restoreExercise(id);
      setExercises((prev) => prev.map((e) => (e.id === id ? { ...e, archivedAt: null } : e)));
    },
    [store],
  );

  const removeExercise = useCallback(
    async (id: string) => {
      if (!store) throw new Error('No workout store');
      const result = await store.removeExercise(id);
      setExercises((prev) =>
        result === 'deleted'
          ? prev.filter((e) => e.id !== id)
          : prev.map((e) => (e.id === id ? { ...e, archivedAt: new Date().toISOString() } : e)),
      );
      return result;
    },
    [store],
  );

  const saveRoutine = useCallback(
    async (routine: Routine) => {
      if (!store) throw new Error('No workout store');
      const index = routines.findIndex((r) => r.id === routine.id);
      // A new routine goes to the end of the list.
      await store.saveRoutine(routine, index === -1 ? routines.length : index);
      setRoutines((prev) =>
        prev.some((r) => r.id === routine.id)
          ? prev.map((r) => (r.id === routine.id ? routine : r))
          : [...prev, routine],
      );
    },
    [store, routines],
  );

  const deleteRoutine = useCallback(
    async (id: string) => {
      if (!store) throw new Error('No workout store');
      await store.deleteRoutine(id);
      setRoutines((prev) => prev.filter((r) => r.id !== id));
    },
    [store],
  );

  return {
    status,
    exercises,
    routines,
    reload,
    createExercise,
    restoreExercise,
    removeExercise,
    saveRoutine,
    deleteRoutine,
  };
}

export type WorkoutLibrary = ReturnType<typeof useWorkoutLibrary>;
