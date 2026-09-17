'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { parseWorkoutSession, startWorkout, workoutToSave } from './calc';
import { DEFAULT_DURATION_MINUTES } from './constants';
import type { LastPerformance, Routine, Workout, WorkoutSession } from './types';
import type { WorkoutStore } from './workout-store';

export type FinishResult = 'saved' | 'pending' | 'empty';

/**
 * The workout being logged. It lives in localStorage (per user) on every change, so a reload, a
 * locked phone or a gym without signal loses nothing; the database only sees it once finished.
 *
 * A finished workout that couldn't be uploaded keeps `finishedAt` set and is retried when the
 * browser comes back online (and on the next load). Uploads are idempotent, so a retry after a
 * lost response doesn't create a duplicate.
 */
export function useWorkoutSession(
  store: WorkoutStore | undefined,
  storageKey: string | undefined,
  onUploaded: (workout: Workout) => void,
) {
  const [session, setSession] = useState<WorkoutSession | null>(null);
  // State, not a ref: the write effect must not run in the same commit as the first read,
  // or it would erase the stored session before it's been restored.
  const [restored, setRestored] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previous, setPrevious] = useState<Record<string, LastPerformance>>({});
  const requested = useRef(new Set<string>());
  const uploadedRef = useRef(onUploaded);
  uploadedRef.current = onUploaded;

  useEffect(() => {
    if (!storageKey) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      setSession(raw ? parseWorkoutSession(JSON.parse(raw)) : null);
    } catch {
      // Unreadable or blocked storage: start without a session.
    }
    setRestored(true);
  }, [storageKey]);

  useEffect(() => {
    if (!restored || !storageKey) return;
    try {
      if (session) window.localStorage.setItem(storageKey, JSON.stringify(session));
      else window.localStorage.removeItem(storageKey);
    } catch {
      // Quota / private mode: the session still works for this page view.
    }
  }, [session, restored, storageKey]);

  // "Previous" for every exercise in the workout; each exercise is asked for once.
  const exerciseIds = session?.workout.exercises.map((e) => e.exerciseId).join(',') ?? '';
  useEffect(() => {
    if (!store || !exerciseIds) return;
    const missing = exerciseIds.split(',').filter((id) => !requested.current.has(id));
    if (!missing.length) return;
    missing.forEach((id) => requested.current.add(id));
    store
      // For a backdated workout, "previous" means before that day.
      .lastPerformance(missing, session?.backdated ? session.workout.startedAt : undefined)
      .then((found) => setPrevious((prev) => ({ ...prev, ...found })))
      // Previous values are a convenience; without them the fields are simply blank.
      .catch(() => missing.forEach((id) => requested.current.delete(id)));
  }, [store, exerciseIds]);

  // Finish and the retry effect can both ask to upload the same workout; they share one request.
  const inFlight = useRef<{ id: string; promise: Promise<boolean> } | null>(null);

  const upload = useCallback(
    (workout: Workout): Promise<boolean> => {
      if (inFlight.current?.id === workout.id) return inFlight.current.promise;
      const promise = send(workout).finally(() => {
        if (inFlight.current?.promise === promise) inFlight.current = null;
      });
      inFlight.current = { id: workout.id, promise };
      return promise;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store],
  );

  async function send(workout: Workout): Promise<boolean> {
    if (!store || !workout.finishedAt) return false;
    const payload = workoutToSave(workout, new Date(workout.finishedAt));
    if (!payload) return false;
    setUploading(true);
    try {
      await store.saveWorkout(payload);
      // Only clear the session that was uploaded — never one started since.
      setSession((current) => (current?.workout.id === workout.id ? null : current));
      // The next workout's "Previous" should include this one.
      requested.current.clear();
      setPrevious({});
      uploadedRef.current(workout);
      return true;
    } catch {
      return false;
    } finally {
      setUploading(false);
    }
  }

  // Retry a pending upload on load and whenever the connection returns.
  const pending = session?.workout.finishedAt ? session.workout : null;
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  useEffect(() => {
    const retryLatest = () => {
      if (pendingRef.current) void upload(pendingRef.current);
    };
    retryLatest();
    window.addEventListener('online', retryLatest);
    return () => window.removeEventListener('online', retryLatest);
  }, [pending?.id, upload]);

  /** `day` (YYYY-MM-DD) logs a workout you forgot on an earlier date. */
  const start = useCallback((routine: Routine | null, fallbackName: string, day?: string) => {
    const backdated = Boolean(day && day !== new Date().toISOString().slice(0, 10));
    setSession((current) =>
      current
        ? current
        : {
            workout: startWorkout(routine, fallbackName, new Date(), day),
            backdated,
            durationMinutes: DEFAULT_DURATION_MINUTES,
            restEndsAt: null,
            restTotal: 0,
          },
    );
  }, []);

  const setDuration = useCallback((durationMinutes: number) => {
    setSession((current) => (current ? { ...current, durationMinutes } : current));
  }, []);

  const update = useCallback((change: (workout: Workout) => Workout) => {
    setSession((current) =>
      current && !current.workout.finishedAt ? { ...current, workout: change(current.workout) } : current,
    );
  }, []);

  const startRest = useCallback((seconds: number) => {
    setSession((current) =>
      current
        ? {
            ...current,
            restEndsAt: Date.now() + seconds * 1000,
            restTotal: seconds,
          }
        : current,
    );
  }, []);

  const adjustRest = useCallback((deltaSeconds: number) => {
    setSession((current) => {
      if (!current?.restEndsAt) return current;
      const now = Date.now();
      const endsAt = Math.max(now, current.restEndsAt + deltaSeconds * 1000);
      return {
        ...current,
        restEndsAt: endsAt,
        restTotal: Math.max(1, current.restTotal + deltaSeconds),
      };
    });
  }, []);

  const stopRest = useCallback(() => {
    setSession((current) => (current ? { ...current, restEndsAt: null, restTotal: 0 } : current));
  }, []);

  const discard = useCallback(() => setSession(null), []);

  /** Mark finished (kept on the device) and try to upload it. */
  const finish = useCallback(async (): Promise<FinishResult> => {
    if (!session) return 'empty';
    // A backdated workout ends its chosen duration after it started, not now.
    const end = session.backdated
      ? new Date(Date.parse(session.workout.startedAt) + session.durationMinutes * 60_000)
      : new Date();
    if (!workoutToSave(session.workout, end)) return 'empty';
    const finished: Workout = {
      ...session.workout,
      finishedAt: end.toISOString(),
    };
    setSession({ ...session, workout: finished, restEndsAt: null, restTotal: 0 });
    return (await upload(finished)) ? 'saved' : 'pending';
  }, [session, upload]);

  const retry = useCallback(() => (pending ? upload(pending) : Promise.resolve(false)), [pending, upload]);

  return {
    session,
    restored,
    previous,
    uploading,
    start,
    update,
    startRest,
    adjustRest,
    stopRest,
    setDuration,
    discard,
    finish,
    retry,
  };
}

export type WorkoutSessionApi = ReturnType<typeof useWorkoutSession>;
