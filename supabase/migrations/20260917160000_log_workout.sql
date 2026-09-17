-- Logging workouts.
--
-- A workout in progress lives on the device (it has to survive a gym with no signal); it reaches
-- the database once, finished, through `save_workout`. Saving is idempotent — the id comes from
-- the client, and a retry after a lost response replaces the workout's contents instead of adding
-- a second copy.
--
-- Both functions are SECURITY INVOKER, so the RLS policies decide what the caller can touch.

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
    insert into workout_exercises (user_id, workout_id, exercise_id, position, notes)
    values (v_user, v_id, (v_exercise ->> 'exercise_id')::uuid, (v_ord - 1)::integer, nullif(btrim(v_exercise ->> 'notes'), ''))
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

-- For each exercise, the completed sets of the most recent finished workout that included it —
-- what "Previous" shows while logging.
create or replace function last_performance(p_exercise_ids uuid[])
returns table (exercise_id uuid, finished_at timestamptz, set_position integer, weight_kg numeric, reps smallint)
language sql
stable
security invoker
set search_path = public
as $$
  with latest as (
    select distinct on (we.exercise_id) we.exercise_id, we.id as we_id, w.finished_at
    from workout_exercises we
    join workouts w on w.id = we.workout_id
    where we.exercise_id = any (p_exercise_ids)
      and w.finished_at is not null
    order by we.exercise_id, w.started_at desc, we.position
  )
  select l.exercise_id, l.finished_at, s.position, s.weight_kg, s.reps
  from latest l
  join workout_sets s on s.workout_exercise_id = l.we_id
  where s.completed
  order by l.exercise_id, s.position;
$$;

revoke execute on function save_workout(jsonb) from public, anon;
grant execute on function save_workout(jsonb) to authenticated;
revoke execute on function last_performance(uuid[]) from public, anon;
grant execute on function last_performance(uuid[]) to authenticated;
