-- Cut Tracker schema.
--
-- Facts live one row per user per day (`entries`); a day that was never tracked simply has no
-- row, and a field that wasn't logged is NULL — never 0. `archived_weeks` records week
-- boundaries only; its days are read back from `entries` by date range, so a day can never be
-- counted twice. Settings and the goal live in `profiles`.
--
-- Every table is user-scoped and protected by RLS, so a missing WHERE clause in application
-- code cannot leak another user's data.

create table if not exists profiles (
  user_id           uuid primary key references auth.users on delete cascade,
  goal_target_weight numeric(5, 2),
  goal_weekly_rate   numeric(4, 2),
  week_start_day     text not null default 'Monday'
    check (week_start_day in ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')),
  archive_view_mode  text not null default 'weekly' check (archive_view_mode in ('weekly','monthly')),
  -- First date of the week currently being edited; everything else is archived.
  live_week_start    date,
  last_backup_at     timestamptz,
  updated_at         timestamptz not null default now()
);

create table if not exists entries (
  user_id    uuid not null references auth.users on delete cascade,
  date       date not null,
  burn       integer check (burn between 0 and 20000),
  eat        integer check (eat between 0 and 20000),
  protein    integer check (protein between 0 and 2000),
  carb       integer check (carb between 0 and 2000),
  fat        integer check (fat between 0 and 2000),
  weight     numeric(5, 2) check (weight between 20 and 400),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table if not exists archived_weeks (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade,
  week_start     date not null,
  week_end       date not null,
  week_start_day text not null,
  archived_at    timestamptz not null default now(),
  unique (user_id, week_start, week_end)
);

create index if not exists entries_user_date_idx on entries (user_id, date desc);
create index if not exists archived_weeks_user_start_idx on archived_weeks (user_id, week_start desc);

alter table profiles enable row level security;
alter table entries enable row level security;
alter table archived_weeks enable row level security;

-- Default deny: these policies are the only way in, and each is scoped to the caller.
create policy "own profile" on profiles
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own entries" on entries
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own archived weeks" on archived_weeks
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Give every new account a profile row, so the app never has to special-case its absence.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
