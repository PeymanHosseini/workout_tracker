-- Two things Supabase's database linter flags on a hosted project.
--
-- 1. `handle_new_user()` is SECURITY DEFINER (it has to be — it runs as the trigger on
--    auth.users), but functions are executable by everyone by default, so it was reachable at
--    /rest/v1/rpc/handle_new_user. Only the trigger needs it.
--
-- 2. A policy written as `user_id = auth.uid()` re-reads the token for every row scanned.
--    Wrapping it as `(select auth.uid())` makes Postgres evaluate it once per query. Same rule,
--    same protection — it only changes how often the value is looked up.

revoke execute on function handle_new_user() from public, anon, authenticated;

drop policy if exists "own profile" on profiles;
create policy "own profile" on profiles
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own entries" on entries;
create policy "own entries" on entries
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own archived weeks" on archived_weeks;
create policy "own archived weeks" on archived_weeks
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own exercises" on exercises;
create policy "own exercises" on exercises
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own routines" on routines;
create policy "own routines" on routines
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own routine exercises" on routine_exercises;
create policy "own routine exercises" on routine_exercises
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own workouts" on workouts;
create policy "own workouts" on workouts
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own workout exercises" on workout_exercises;
create policy "own workout exercises" on workout_exercises
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own workout sets" on workout_sets;
create policy "own workout sets" on workout_sets
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
