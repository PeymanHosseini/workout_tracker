'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Workout } from './types';
import type { WorkoutStore } from './workout-store';

/** Enough for years of training at a single user's pace; everything is computed on the device. */
const LIMIT = 1000;

type Status = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Every finished workout, newest first — for the history, its calendar and the Training stats.
 * Re-fetched whenever a screen that shows them opens, while the previous copy stays on screen
 * (no placeholder flash). A workout finished or deleted here is applied in place.
 */
export function useFinishedWorkouts(store: WorkoutStore | undefined, active: boolean) {
  const [status, setStatus] = useState<Status>('idle');
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const loaded = useRef(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!store || !active) return;
    let cancelled = false;
    if (!loaded.current) setStatus('loading');
    store
      .listWorkouts({ limit: LIMIT })
      .then((list) => {
        if (cancelled) return;
        loaded.current = true;
        setWorkouts(list);
        setStatus('ready');
      })
      .catch(() => {
        // Keep showing what we had; only a first load without data is an error.
        if (!cancelled && !loaded.current) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [store, active, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  /** A workout that was just uploaded; replaces a copy with the same id (a retried upload). */
  const add = useCallback((workout: Workout) => {
    setWorkouts((prev) =>
      [workout, ...prev.filter((w) => w.id !== workout.id)].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    );
  }, []);

  const remove = useCallback(
    async (id: string) => {
      if (!store) throw new Error('No workout store');
      await store.deleteWorkout(id);
      setWorkouts((prev) => prev.filter((w) => w.id !== id));
    },
    [store],
  );

  return { status, workouts, reload, add, remove };
}

export type FinishedWorkouts = ReturnType<typeof useFinishedWorkouts>;
