'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Workout } from './types';
import type { WorkoutStore } from './workout-store';

const PAGE_SIZE = 20;

type Status = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Finished workouts, newest first, a page at a time. Loaded the first time the Workout tab opens;
 * a workout that finishes afterwards is added in place instead of reloading everything.
 */
export function useWorkoutHistory(store: WorkoutStore | undefined, active: boolean) {
  const [status, setStatus] = useState<Status>('idle');
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const busy = useRef(false);

  const reload = useCallback(async () => {
    if (!store || busy.current) return;
    busy.current = true;
    setStatus('loading');
    try {
      const page = await store.listWorkouts({ limit: PAGE_SIZE });
      setWorkouts(page);
      setHasMore(page.length === PAGE_SIZE);
      setStatus('ready');
    } catch {
      setStatus('error');
    } finally {
      busy.current = false;
    }
  }, [store]);

  useEffect(() => {
    if (active && status === 'idle') void reload();
  }, [active, status, reload]);

  const loadMore = useCallback(async () => {
    if (!store || busy.current || !workouts.length) return;
    busy.current = true;
    setLoadingMore(true);
    try {
      const page = await store.listWorkouts({ before: workouts[workouts.length - 1].startedAt, limit: PAGE_SIZE });
      setWorkouts((prev) => [...prev, ...page.filter((w) => !prev.some((p) => p.id === w.id))]);
      setHasMore(page.length === PAGE_SIZE);
    } catch {
      // The button stays, so the user can try again.
    } finally {
      busy.current = false;
      setLoadingMore(false);
    }
  }, [store, workouts]);

  /** A workout that was just uploaded. Replaces a copy with the same id (a retried upload). */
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

  return { status, workouts, hasMore, loadingMore, reload, loadMore, add, remove };
}

export type WorkoutHistoryApi = ReturnType<typeof useWorkoutHistory>;
