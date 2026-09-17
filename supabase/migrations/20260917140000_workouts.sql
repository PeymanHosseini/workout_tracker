-- Workout tracking.
--
--   exercises ─┬─ routine_exercises ── routines        (the plan)
--              └─ workout_exercises ── workouts        (what was done)
--                        └─ workout_sets               (one row per set)
--
-- As with `entries`, a value that wasn't logged is NULL — never 0. A set with no weight is a
-- bodyweight set or an unfilled one, and must not pull a volume or 1RM figure down.
--
-- Every child row carries `user_id`, and its foreign keys are composite `(id, user_id)`: RLS only
-- checks the row being written, not the row a foreign key points at, so without this a user
-- could attach another user's exercise id to their own workout.

create table if not exists exercises (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  muscle_group text check (char_length(muscle_group) <= 40),
  equipment    text check (char_length(equipment) <= 40),
  -- Hidden from pickers but kept, so old workouts still show what was done.
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, user_id)
);

create unique index if not exists exercises_user_name_idx on exercises (user_id, lower(btrim(name)));

create table if not exists routines (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  position   integer not null default 0,
  notes      text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists routine_exercises (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  routine_id   uuid not null,
  exercise_id  uuid not null,
  position     integer not null check (position >= 0),
  target_sets  smallint not null default 3 check (target_sets between 1 and 20),
  rest_seconds smallint check (rest_seconds between 0 and 3600),
  notes        text check (char_length(notes) <= 2000),
  foreign key (routine_id, user_id) references routines (id, user_id) on delete cascade,
  -- Restrict: archive an exercise instead of deleting it out from under a routine.
  foreign key (exercise_id, user_id) references exercises (id, user_id) on delete restrict,
  -- Deferred so a reorder can swap positions inside one transaction.
  unique (routine_id, position) deferrable initially deferred
);

create table if not exists workouts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade,
  -- The routine it was started from; the workout survives the routine being deleted.
  routine_id  uuid,
  -- Copied at start, so renaming or deleting the routine doesn't rewrite history.
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  started_at  timestamptz not null default now(),
  -- NULL = still in progress.
  finished_at timestamptz,
  notes       text check (char_length(notes) <= 2000),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  foreign key (routine_id, user_id) references routines (id, user_id) on delete set null (routine_id),
  check (finished_at is null or finished_at >= started_at)
);

-- At most one workout in progress per user, so "resume" is never ambiguous.
create unique index if not exists workouts_one_active_idx on workouts (user_id) where finished_at is null;
create index if not exists workouts_user_started_idx on workouts (user_id, started_at desc);

-- An exercise as performed within a workout. The same exercise may appear twice.
create table if not exists workout_exercises (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade,
  workout_id  uuid not null,
  exercise_id uuid not null,
  position    integer not null check (position >= 0),
  notes       text check (char_length(notes) <= 2000),
  unique (id, user_id),
  foreign key (workout_id, user_id) references workouts (id, user_id) on delete cascade,
  foreign key (exercise_id, user_id) references exercises (id, user_id) on delete restrict,
  unique (workout_id, position) deferrable initially deferred
);

-- "Last time I did this exercise" — the lookup that prefills a new workout.
create index if not exists workout_exercises_user_exercise_idx on workout_exercises (user_id, exercise_id);

create table if not exists workout_sets (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users on delete cascade,
  workout_exercise_id uuid not null,
  position            integer not null check (position >= 0),
  kind                text not null default 'normal'
    check (kind in ('normal', 'warmup', 'drop', 'failure')),
  weight_kg           numeric(6, 2) check (weight_kg between 0 and 1000),
  reps                smallint check (reps between 0 and 1000),
  completed           boolean not null default false,
  foreign key (workout_exercise_id, user_id)
    references workout_exercises (id, user_id) on delete cascade,
  unique (workout_exercise_id, position) deferrable initially deferred
);

alter table exercises enable row level security;
alter table routines enable row level security;
alter table routine_exercises enable row level security;
alter table workouts enable row level security;
alter table workout_exercises enable row level security;
alter table workout_sets enable row level security;

create policy "own exercises" on exercises
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own routines" on routines
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own routine exercises" on routine_exercises
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own workouts" on workouts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own workout exercises" on workout_exercises
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own workout sets" on workout_sets
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
