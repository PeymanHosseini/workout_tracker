-- "Previous" for a workout being logged for an earlier day must come from before that day —
-- otherwise a session logged late would prefill from one that happened after it.
create or replace function last_performance(p_exercise_ids uuid[], p_before timestamptz default null)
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
      and (p_before is null or w.started_at < p_before)
    order by we.exercise_id, w.started_at desc, we.position
  )
  select l.exercise_id, l.finished_at, s.position, s.weight_kg, s.reps
  from latest l
  join workout_sets s on s.workout_exercise_id = l.we_id
  where s.completed
  order by l.exercise_id, s.position;
$$;

revoke execute on function last_performance(uuid[], timestamptz) from public, anon;
grant execute on function last_performance(uuid[], timestamptz) to authenticated;
-- The single-argument version is gone; everything calls the new one.
drop function if exists last_performance(uuid[]);
