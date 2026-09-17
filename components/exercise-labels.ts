import { formatRest } from '../lib/calc';
import { EQUIPMENT, MUSCLE_GROUPS, REST_OPTIONS, type Equipment, type MuscleGroup } from '../lib/constants';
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

/** Choices for a rest-timer dropdown ("Off", "30 s" … "5 min"); values are seconds or 'off'. */
export function restOptions(t: Translate): Array<{ value: string; label: string }> {
  return REST_OPTIONS.map((seconds) => {
    if (seconds === null) return { value: 'off', label: t('routine.restOff') };
    const { value, unit } = formatRest(seconds);
    return { value: String(seconds), label: t(unit === 's' ? 'rest.s' : 'rest.min', { n: value }) };
  });
}

export const restToOption = (seconds: number | null) => (seconds === null ? 'off' : String(seconds));
export const optionToRest = (value: string) => (value === 'off' ? null : Number(value));
