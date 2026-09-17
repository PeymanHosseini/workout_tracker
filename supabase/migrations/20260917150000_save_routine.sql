-- Save a routine and its exercise list in one transaction.
--
-- Done client-side this would be several requests (upsert the routine, drop the old list, insert
-- the new one), and a dropped connection between them would leave a routine with no exercises.
--
-- SECURITY INVOKER: it runs as the caller, so the RLS policies on both tables still apply — an
-- id belonging to another user can be neither read nor overwritten.

create or replace function save_routine(
  p_id        uuid,
  p_name      text,
  p_notes     text,
  p_position  integer,
  -- [{ "exercise_id": uuid, "target_sets": int, "rest_seconds": int | null, "notes": text }]
  p_exercises jsonb
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_id   uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(p_exercises, '[]'::jsonb)) <> 'array' then
    raise exception 'p_exercises must be an array' using errcode = '22023';
  end if;

  -- An existing routine keeps its place in the list; only a new one takes p_position.
  insert into routines (id, user_id, name, notes, position)
  values (coalesce(p_id, gen_random_uuid()), v_user, btrim(p_name), nullif(btrim(p_notes), ''), coalesce(p_position, 0))
  on conflict (id) do update
    set name = excluded.name, notes = excluded.notes, updated_at = now()
  returning id into v_id;

  delete from routine_exercises where routine_id = v_id;

  insert into routine_exercises (user_id, routine_id, exercise_id, position, target_sets, rest_seconds, notes)
  select
    v_user,
    v_id,
    (item ->> 'exercise_id')::uuid,
    (ord - 1)::integer,
    coalesce((item ->> 'target_sets')::smallint, 3),
    (item ->> 'rest_seconds')::smallint,
    nullif(btrim(item ->> 'notes'), '')
  from jsonb_array_elements(coalesce(p_exercises, '[]'::jsonb)) with ordinality as list(item, ord);

  return v_id;
end;
$$;

revoke execute on function save_routine(uuid, text, text, integer, jsonb) from public, anon;
grant execute on function save_routine(uuid, text, text, integer, jsonb) to authenticated;
