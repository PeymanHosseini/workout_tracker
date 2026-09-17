-- Link exercises to the bundled catalogue (free-exercise-db), which provides their pictures.
-- NULL = a custom exercise with no catalogue entry.
alter table exercises
  add column if not exists catalog_id text check (char_length(catalog_id) <= 100);

-- Exercises created from the old built-in suggestion list get their catalogue match.
update exercises e
set catalog_id = m.catalog_id
from (values
  ('bench press (barbell)', 'Barbell_Bench_Press_-_Medium_Grip'),
  ('incline bench press (dumbbell)', 'Incline_Dumbbell_Press'),
  ('chest fly (cable)', 'Cable_Crossover'),
  ('push up', 'Pushups'),
  ('deadlift (barbell)', 'Barbell_Deadlift'),
  ('pull up', 'Pullups'),
  ('lat pulldown (cable)', 'Wide-Grip_Lat_Pulldown'),
  ('bent over row (barbell)', 'Bent_Over_Barbell_Row'),
  ('seated cable row', 'Seated_Cable_Rows'),
  ('overhead press (barbell)', 'Barbell_Shoulder_Press'),
  ('shoulder press (dumbbell)', 'Dumbbell_Shoulder_Press'),
  ('lateral raise (dumbbell)', 'Side_Lateral_Raise'),
  ('face pull (cable)', 'Face_Pull'),
  ('bicep curl (dumbbell)', 'Dumbbell_Bicep_Curl'),
  ('hammer curl (dumbbell)', 'Hammer_Curls'),
  ('triceps pushdown (cable)', 'Triceps_Pushdown'),
  ('skullcrusher (barbell)', 'EZ-Bar_Skullcrusher'),
  ('dips', 'Dips_-_Triceps_Version'),
  ('plank', 'Plank'),
  ('hanging leg raise', 'Hanging_Leg_Raise'),
  ('cable crunch', 'Cable_Crunch'),
  ('squat (barbell)', 'Barbell_Squat'),
  ('leg press (machine)', 'Leg_Press'),
  ('leg extension (machine)', 'Leg_Extensions'),
  ('bulgarian split squat', 'Split_Squat_with_Dumbbells'),
  ('romanian deadlift (barbell)', 'Romanian_Deadlift'),
  ('lying leg curl (machine)', 'Lying_Leg_Curls'),
  ('hip thrust (barbell)', 'Barbell_Hip_Thrust'),
  ('standing calf raise (machine)', 'Standing_Calf_Raises'),
  ('treadmill', 'Running_Treadmill')
) as m(name, catalog_id)
where lower(btrim(e.name)) = m.name and e.catalog_id is null;
