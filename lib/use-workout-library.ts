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
export function useWorkoutLibrary(store: WorkoutStore | undefined, active: boolean, cacheKey?: string) {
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
      writeCache(cacheKey, data);
    } catch {
      // Offline (a gym basement): the last copy is enough to log a workout by name.
      const cached = readCache(cacheKey);
      if (cached) {
        setExercises(cached.exercises);
        setRoutines(cached.routines);
        setStatus('ready');
      } else {
        setStatus('error');
      }
    } finally {
      loading.current = false;
    }
  }, [store, cacheKey]);

  // Keep the cached copy in step with edits made this session.
  useEffect(() => {
    if (status === 'ready') writeCache(cacheKey, { exercises, routines });
  }, [status, exercises, routines, cacheKey]);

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

type LibraryData = { exercises: Exercise[]; routines: Routine[] };

function writeCache(key: string | undefined, data: LibraryData) {
  if (!key) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Storage full or blocked: the cache is only a fallback.
  }
}

/** The cached copy, shape-checked (it's inbound data like any other). */
function readCache(key: string | undefined): LibraryData | null {
  if (!key) return null;
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? 'null') as unknown;
    if (!raw || typeof raw !== 'object') return null;
    const { exercises, routines } = raw as Record<string, unknown>;
    if (!Array.isArray(exercises) || !Array.isArray(routines)) return null;
    const isExercise = (e: unknown): e is Exercise =>
      !!e && typeof e === 'object' && typeof (e as Exercise).id === 'string' && typeof (e as Exercise).name === 'string';
    const isRoutine = (r: unknown): r is Routine =>
      !!r &&
      typeof r === 'object' &&
      typeof (r as Routine).id === 'string' &&
      typeof (r as Routine).name === 'string' &&
      Array.isArray((r as Routine).exercises);
    return { exercises: exercises.filter(isExercise), routines: routines.filter(isRoutine) };
  } catch {
    return null;
  }
}
