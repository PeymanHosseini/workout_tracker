/**
 * Turns what an iPhone sends from Apple Health into one record per day for `ingest_health`.
 *
 * Two shapes are accepted:
 *
 * 1. Health Auto Export's REST API export:
 *      { "data": { "metrics": [ { "name": "active_energy", "units": "kcal",
 *                                 "data": [ { "date": "2026-12-13 00:00:00 +0100", "qty": 281 } ] } ] } }
 *    With "Summarize Data" on there's one point per day; without it, many — energy and
 *    nutrients are summed per day, weight takes the day's last reading.
 *
 * 2. Our own simple shape, for an iOS Shortcut or a future native app:
 *      { "days": [ { "date": "2026-12-13", "activeKcal": 281, "dietaryKcal": 2210,
 *                    "basalKcal": 1470, "protein": 160, "carb": 210, "fat": 70, "weight": 75.5 } ] }
 *    or one day on its own, flat — far easier to build in Shortcuts than a list of dictionaries:
 *      { "date": "2026-12-13", "activeKcal": 281, "dietaryKcal": 2210, … }
 *    Values may be numbers or numeric text ("281.5", or "281,5" from a German-locale phone),
 *    since a Shortcuts field typed as Text sends its number as a string.
 *
 * Dates are taken as written (the phone's local calendar day), never shifted through UTC.
 * Pure: no network, no React — the route does the I/O.
 */

export type HealthDay = {
  date: string;
  active_kcal?: number;
  basal_kcal?: number;
  dietary_kcal?: number;
  protein_g?: number;
  carb_g?: number;
  fat_g?: number;
  weight_kg?: number;
};

type Field = Exclude<keyof HealthDay, 'date'>;

/** How each field combines several readings on one day. */
const COMBINE: Record<Field, 'sum' | 'last'> = {
  active_kcal: 'sum',
  basal_kcal: 'sum',
  dietary_kcal: 'sum',
  protein_g: 'sum',
  carb_g: 'sum',
  fat_g: 'sum',
  weight_kg: 'last',
};

/** Health Auto Export metric names (snake_case), with the spellings seen in the wild. */
const METRICS: Record<string, Field> = {
  active_energy: 'active_kcal',
  active_energy_burned: 'active_kcal',
  basal_energy_burned: 'basal_kcal',
  resting_energy: 'basal_kcal',
  dietary_energy: 'dietary_kcal',
  dietary_energy_consumed: 'dietary_kcal',
  protein: 'protein_g',
  dietary_protein: 'protein_g',
  carbohydrates: 'carb_g',
  dietary_carbohydrates: 'carb_g',
  total_fat: 'fat_g',
  dietary_fat_total: 'fat_g',
  weight_body_mass: 'weight_kg',
  body_mass: 'weight_kg',
};

/** Our simple shape's keys. */
const SIMPLE: Record<string, Field> = {
  activeKcal: 'active_kcal',
  basalKcal: 'basal_kcal',
  restingKcal: 'basal_kcal',
  dietaryKcal: 'dietary_kcal',
  eat: 'dietary_kcal',
  protein: 'protein_g',
  carb: 'carb_g',
  fat: 'fat_g',
  weight: 'weight_kg',
};

/** A reading in the unit the database stores (kcal, g, kg), or null if the unit is unknown. */
function convert(field: Field, qty: number, units: string): number | null {
  const unit = units.trim().toLowerCase();
  if (field === 'weight_kg') {
    if (unit === '' || unit === 'kg') return qty;
    if (unit === 'lb' || unit === 'lbs') return qty * 0.45359237;
    if (unit === 'g') return qty / 1000;
    if (unit === 'st') return qty * 6.35029318;
    return null;
  }
  if (field.endsWith('_kcal')) {
    if (unit === '' || unit === 'kcal' || unit === 'cal') return qty;
    if (unit === 'kj') return qty / 4.184;
    return null;
  }
  // Nutrients
  if (unit === '' || unit === 'g') return qty;
  if (unit === 'mg') return qty / 1000;
  if (unit === 'kg') return qty * 1000;
  return null;
}

/** "2026-12-13 00:00:00 +0100" or "2026-12-13" → "2026-12-13"; anything else → null. */
export function dayOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d), 12);
  // Rejects 2026-02-31 and friends.
  if (date.getFullYear() !== Number(y) || date.getMonth() !== Number(m) - 1 || date.getDate() !== Number(d)) {
    return null;
  }
  return `${y}-${m}-${d}`;
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** A number, or numeric text in the simple shape ("281.5" / "281,5"); anything else → null. */
function simpleNumber(value: unknown): number | null {
  if (isNumber(value)) return value;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return null;
  return Number(text.replace(',', '.'));
}

export class HealthPayloadError extends Error {}

/** Parse either shape into days (sorted by date). Throws HealthPayloadError on a foreign shape. */
export function parseHealthPayload(body: unknown): HealthDay[] {
  if (!body || typeof body !== 'object') throw new HealthPayloadError('Expected a JSON object.');
  const root = body as Record<string, unknown>;

  type Acc = { value: number; at: string };
  const days = new Map<string, Partial<Record<Field, Acc>>>();

  function add(date: string, field: Field, value: number, at: string) {
    const day = days.get(date) ?? {};
    const prev = day[field];
    if (!prev) day[field] = { value, at };
    else if (COMBINE[field] === 'sum') day[field] = { value: prev.value + value, at };
    else if (at >= prev.at) day[field] = { value, at };
    days.set(date, day);
  }

  const data = root.data as Record<string, unknown> | undefined;
  if (data && typeof data === 'object' && Array.isArray(data.metrics)) {
    for (const metric of data.metrics as unknown[]) {
      if (!metric || typeof metric !== 'object') continue;
      const { name, units, data: points } = metric as Record<string, unknown>;
      const field = typeof name === 'string' ? METRICS[name.toLowerCase()] : undefined;
      if (!field || !Array.isArray(points)) continue;
      for (const point of points as unknown[]) {
        if (!point || typeof point !== 'object') continue;
        const { date: when, qty } = point as Record<string, unknown>;
        const date = dayOf(when);
        if (!date || !isNumber(qty)) continue;
        const value = convert(field, qty, typeof units === 'string' ? units : '');
        if (value !== null) add(date, field, value, String(when));
      }
    }
  } else if (Array.isArray(root.days) || typeof root.date === 'string') {
    const items = Array.isArray(root.days) ? (root.days as unknown[]) : [root];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const record = item as Record<string, unknown>;
      const date = dayOf(record.date);
      if (!date) continue;
      for (const [key, field] of Object.entries(SIMPLE)) {
        const value = simpleNumber(record[key]);
        // The simple shape carries the day's totals: a later key replaces, never adds.
        if (value !== null) {
          const day = days.get(date) ?? {};
          day[field] = { value, at: '' };
          days.set(date, day);
        }
      }
    }
  } else {
    throw new HealthPayloadError(
      'Expected Health Auto Export JSON ({ data: { metrics } }), { days: [...] } or one day { date, ... }.',
    );
  }

  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, fields]) => {
      const day: HealthDay = { date };
      for (const [field, acc] of Object.entries(fields) as Array<[Field, Acc]>) {
        day[field] = field === 'weight_kg' ? Math.round(acc.value * 100) / 100 : Math.round(acc.value);
      }
      // 0 kcal eaten means nothing logged yet (a shortcut run before breakfast sums to 0), and
      // a blank day must stay blank — never 0 — or it drags every average down. Its macros
      // are 0 for the same reason. A later sync with real food fills them in.
      if (day.dietary_kcal === 0) {
        delete day.dietary_kcal;
        delete day.protein_g;
        delete day.carb_g;
        delete day.fat_g;
      }
      return day;
    });
}
