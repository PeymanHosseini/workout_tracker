import { EQUIPMENT, MUSCLE_GROUPS, type Equipment, type MuscleGroup } from '../lib/constants';
import type { Translate } from '../lib/i18n';

const isMuscle = (v: string | null): v is MuscleGroup => MUSCLE_GROUPS.includes(v as MuscleGroup);
const isEquipment = (v: string | null): v is Equipment => EQUIPMENT.includes(v as Equipment);

/** "Chest · Barbell" in the current language; unknown or unset parts are left out. */
export function exerciseMeta(
  exercise: { muscleGroup: string | null; equipment: string | null },
  t: Translate,
): string {
  return [
    isMuscle(exercise.muscleGroup) ? t(`muscle.${exercise.muscleGroup}`) : null,
    isEquipment(exercise.equipment) ? t(`equipment.${exercise.equipment}`) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
