-- Resuming a workout on another device: the workout in progress is mirrored to the server
-- (finished_at NULL), so its rest settings have to travel with it.
alter table workout_exercises
  add column if not exists rest_seconds smallint check (rest_seconds between 0 and 3600);

-- Same as before, plus rest_seconds per exercise. A workout in progress is saved with
-- finished_at NULL; the partial unique index still allows only one per user, so a second device
-- trying to mirror its own gets a unique violation rather than overwriting this one.
create or replace function save_workout(p_workout jsonb) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user     uuid := auth.uid();
  v_id       uuid := (p_workout ->> 'id')::uuid;
  v_exercise jsonb;
  v_we_id    uuid;
  v_ord      bigint;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if jsonb_typeof(p_workout -> 'exercises') <> 'array' then
    raise exception 'exercises must be an array' using errcode = '22023';
  end if;

  -- A device still mirroring its copy must never un-finish a workout another device has already
  -- finished: that copy is the record now.
  if (p_workout ->> 'finished_at') is null
     and exists (select 1 from workouts w where w.id = v_id and w.finished_at is not null) then
    return v_id;
  end if;

  insert into workouts (id, user_id, routine_id, name, started_at, finished_at, notes)
  values (
    v_id,
    v_user,
    -- The routine may have been deleted while the workout ran; the workout is kept regardless.
    (select r.id from routines r where r.id = nullif(p_workout ->> 'routine_id', '')::uuid),
    btrim(p_workout ->> 'name'),
    (p_workout ->> 'started_at')::timestamptz,
    (p_workout ->> 'finished_at')::timestamptz,
    nullif(btrim(p_workout ->> 'notes'), '')
  )
  on conflict (id) do update
    set name = excluded.name,
        started_at = excluded.started_at,
        finished_at = excluded.finished_at,
        notes = excluded.notes,
        updated_at = now();

  -- Sets go with their exercises (on delete cascade).
  delete from workout_exercises where workout_id = v_id;

  for v_exercise, v_ord in
    select item, ord from jsonb_array_elements(p_workout -> 'exercises') with ordinality as list(item, ord)
  loop
    insert into workout_exercises (user_id, workout_id, exercise_id, position, notes, rest_seconds)
    values (
      v_user,
      v_id,
      (v_exercise ->> 'exercise_id')::uuid,
      (v_ord - 1)::integer,
      nullif(btrim(v_exercise ->> 'notes'), ''),
      (v_exercise ->> 'rest_seconds')::smallint
    )
    returning id into v_we_id;

    insert into workout_sets (user_id, workout_exercise_id, position, kind, weight_kg, reps, completed)
    select
      v_user,
      v_we_id,
      (set_ord - 1)::integer,
      coalesce(s ->> 'kind', 'normal'),
      -- A blank stays NULL: a bodyweight set has no weight, and must not be averaged as 0.
      nullif(s ->> 'weight_kg', '')::numeric,
      nullif(s ->> 'reps', '')::smallint,
      coalesce((s ->> 'completed')::boolean, false)
    from jsonb_array_elements(coalesce(v_exercise -> 'sets', '[]'::jsonb)) with ordinality as sets(s, set_ord);
  end loop;

  return v_id;
end;
$$;
