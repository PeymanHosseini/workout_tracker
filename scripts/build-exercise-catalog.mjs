#!/usr/bin/env node
/**
 * Builds lib/exercise-catalog.json from free-exercise-db (https://github.com/yuhonas/free-exercise-db,
 * public domain / Unlicense): ~870 exercises, each with a start and an end photo.
 *
 * Pinned to a commit so ids and image paths can't shift under saved exercises. To update, change
 * COMMIT and re-run:  node scripts/build-exercise-catalog.mjs
 *
 * Output is compact rows — [id, name, muscle, equipment, category] — with muscle and equipment
 * already mapped to this app's MUSCLE_GROUPS / EQUIPMENT keys.
 */
import { writeFile } from 'node:fs/promises';

const COMMIT = 'a859101d633a01c4a1a920d6a8ce41dabba0705f';
const SOURCE = `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${COMMIT}/dist/exercises.json`;

const MUSCLE = {
  abdominals: 'abs',
  abductors: 'glutes',
  adductors: 'quads',
  biceps: 'biceps',
  calves: 'calves',
  chest: 'chest',
  forearms: 'forearms',
  glutes: 'glutes',
  hamstrings: 'hamstrings',
  lats: 'back',
  'lower back': 'back',
  'middle back': 'back',
  neck: 'other',
  quadriceps: 'quads',
  shoulders: 'shoulders',
  traps: 'back',
  triceps: 'triceps',
};

const EQUIPMENT = {
  barbell: 'barbell',
  'e-z curl bar': 'barbell',
  dumbbell: 'dumbbell',
  machine: 'machine',
  cable: 'cable',
  'body only': 'bodyweight',
  kettlebells: 'kettlebell',
  bands: 'band',
};

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`Download failed: ${response.status}`);
const exercises = await response.json();

const rows = exercises
  .map((e) => [
    e.id,
    e.name.trim(),
    e.category === 'cardio' ? 'cardio' : MUSCLE[e.primaryMuscles?.[0]] ?? 'other',
    EQUIPMENT[e.equipment] ?? (e.equipment ? 'other' : 'bodyweight'),
    e.category,
  ])
  .sort((a, b) => a[1].localeCompare(b[1]));

const unmapped = [...new Set(exercises.flatMap((e) => e.primaryMuscles).filter((m) => !(m in MUSCLE)))];
if (unmapped.length) throw new Error(`Unmapped muscles: ${unmapped.join(', ')}`);

const out = new URL('../lib/exercise-catalog.json', import.meta.url);
await writeFile(out, `${JSON.stringify({ commit: COMMIT, rows })}\n`);
console.log(`Wrote ${rows.length} exercises to ${out.pathname}`);
