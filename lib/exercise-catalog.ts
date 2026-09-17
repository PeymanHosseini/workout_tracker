import type { Equipment, MuscleGroup } from './constants';

/**
 * The bundled exercise catalogue: free-exercise-db (public domain), ~870 exercises with photos.
 * Built by scripts/build-exercise-catalog.mjs; the JSON is loaded on demand (it's ~70 KB), while
 * picture URLs need only the id.
 */

/** Must match COMMIT in scripts/build-exercise-catalog.mjs. */
const CATALOG_COMMIT = 'a859101d633a01c4a1a920d6a8ce41dabba0705f';
const IMAGE_BASE = `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${CATALOG_COMMIT}/exercises`;

export type CatalogExercise = {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: Equipment;
  category: string;
};

/** Frame 0 is the start position, frame 1 the end. */
export function exerciseImage(catalogId: string, frame: 0 | 1 = 0): string {
  return `${IMAGE_BASE}/${encodeURIComponent(catalogId)}/${frame}.jpg`;
}

let pending: Promise<CatalogExercise[]> | null = null;

export function loadCatalog(): Promise<CatalogExercise[]> {
  pending ??= import('./exercise-catalog.json')
    .then((module) =>
      (module.default.rows as Array<[string, string, string, string, string]>).map(
        ([id, name, muscleGroup, equipment, category]) => ({
          id,
          name,
          muscleGroup: muscleGroup as MuscleGroup,
          equipment: equipment as Equipment,
          category,
        }),
      ),
    )
    .catch((error) => {
      pending = null; // let a later call retry
      throw error;
    });
  return pending;
}

/** Shown in the picker before anything is typed: the staples of most gym programmes. */
export const POPULAR_CATALOG_IDS = [
  'Barbell_Bench_Press_-_Medium_Grip',
  'Incline_Dumbbell_Press',
  'Cable_Crossover',
  'Pushups',
  'Barbell_Deadlift',
  'Pullups',
  'Wide-Grip_Lat_Pulldown',
  'Bent_Over_Barbell_Row',
  'Seated_Cable_Rows',
  'Barbell_Shoulder_Press',
  'Dumbbell_Shoulder_Press',
  'Side_Lateral_Raise',
  'Face_Pull',
  'Dumbbell_Bicep_Curl',
  'Hammer_Curls',
  'Triceps_Pushdown',
  'EZ-Bar_Skullcrusher',
  'Dips_-_Triceps_Version',
  'Plank',
  'Hanging_Leg_Raise',
  'Cable_Crunch',
  'Barbell_Squat',
  'Leg_Press',
  'Leg_Extensions',
  'Split_Squat_with_Dumbbells',
  'Romanian_Deadlift',
  'Lying_Leg_Curls',
  'Barbell_Hip_Thrust',
  'Standing_Calf_Raises',
  'Running_Treadmill',
];
