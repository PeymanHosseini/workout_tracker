-- Apple Health import, and field-level day writes.
--
-- Apple Health has no cloud API: its numbers only leave the phone through an app on the phone
-- (Health Auto Export today, our own iOS app later). That app posts to /api/health/ingest with a
-- personal sync key; the route hands the parsed days to `ingest_health` below.
--
-- Two rules shape everything here:
--
-- 1. A value you typed is never overwritten by an import. `entries.auto_fields` lists the
--    columns of a day whose current value came from Apple Health; an import may only change a
--    column that is blank or already in that list, and typing into a column takes it out.
--
-- 2. Writes are per field, not per row. The app used to upsert whole rows, so a device holding a
--    stale copy of a day would blank out a value imported (or typed on another device) since.
--    `patch_entries` changes only the columns it is given.
--
-- Burn is computed, not imported: resting kcal (a fixed number set in Settings, since the
-- watch only records resting energy while it's worn) + the day's Active Energy. With no resting
-- value set, burn is left alone. The raw daily numbers are kept in `health_days`.

create extension if not exists pgcrypto with schema extensions;

-- ── Settings ─────────────────────────────────────────────────────────────────────────────────

alter table profiles
  add column if not exists resting_kcal integer check (resting_kcal between 500 and 6000);

alter table entries
  add column if not exists auto_fields text[] not null default '{}';

-- ── Raw Apple Health numbers, one row per user per day ───────────────────────────────────────

create table if not exists health_days (
  user_id      uuid not null references auth.users on delete cascade,
  date         date not null,
  active_kcal  integer check (active_kcal between 0 and 20000),
  basal_kcal   integer check (basal_kcal between 0 and 20000),
  dietary_kcal integer check (dietary_kcal between 0 and 20000),
  protein_g    integer check (protein_g between 0 and 2000),
  carb_g       integer check (carb_g between 0 and 2000),
  fat_g        integer check (fat_g between 0 and 2000),
  weight_kg    numeric(5, 2) check (weight_kg between 20 and 400),
  updated_at   timestamptz not null default now(),
  primary key (user_id, date)
);

alter table health_days enable row level security;

-- Explicit, not left to default privileges: `db push` runs as a temporary role, whose new tables
-- get no grants (see 20260922010000_grant_table_access.sql). Read-only for the app; only
-- ingest_health writes here.
revoke all on health_days from anon, authenticated;
grant select on health_days to authenticated;
grant all privileges on health_days to service_role;

drop policy if exists "own health days" on health_days;
create policy "own health days" on health_days
  for select using (user_id = (select auth.uid()));

-- ── Sync keys ────────────────────────────────────────────────────────────────────────────────
-- Only a SHA-256 hash is stored; the key itself is shown once, when it's made.

create table if not exists api_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  token_hash   text not null unique,
  -- First characters of the key, so a list of keys can be told apart.
  hint         text not null,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);

create index if not exists api_tokens_user_idx on api_tokens (user_id, created_at desc);

alter table api_tokens enable row level security;

-- Readable and revocable (update) by their owner; created only through create_api_token.
drop policy if exists "own api tokens read" on api_tokens;
create policy "own api tokens read" on api_tokens
  for select using (user_id = (select auth.uid()));

drop policy if exists "own api tokens revoke" on api_tokens;
create policy "own api tokens revoke" on api_tokens
  for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Explicit grants, as for health_days: read your keys, set revoked_at; nothing else.
revoke all on api_tokens from anon, authenticated;
grant select on api_tokens to authenticated;
grant update (revoked_at) on api_tokens to authenticated;
grant all privileges on api_tokens to service_role;

create or replace function create_api_token(p_name text) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user  uuid := auth.uid();
  v_token text;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if (select count(*) from api_tokens where user_id = v_user and revoked_at is null) >= 10 then
    raise exception 'too many sync keys' using errcode = '54000';
  end if;

  v_token := 'ft_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into api_tokens (user_id, name, token_hash, hint)
  values (
    v_user,
    coalesce(nullif(btrim(p_name), ''), 'Apple Health'),
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    left(v_token, 9)
  );
  return v_token;
end;
$$;

revoke execute on function create_api_token(text) from public, anon;
grant execute on function create_api_token(text) to authenticated;

-- ── Field-level day writes (used by the app for every Nutrition save) ────────────────────────
-- p_patches: [{"date":"2026-12-14","eat":1900,"weight":null}, …] — only the keys present are
-- touched; null clears a column. A row left with nothing in it is removed.

create or replace function patch_entries(p_patches jsonb) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user  uuid := auth.uid();
  v_patch jsonb;
  v_date  date;
  v_keys  text[];
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if jsonb_typeof(p_patches) <> 'array' or jsonb_array_length(p_patches) > 400 then
    raise exception 'patches must be an array of at most 400 days' using errcode = '22023';
  end if;

  for v_patch in select value from jsonb_array_elements(p_patches) loop
    v_date := (v_patch ->> 'date')::date;
    select coalesce(array_agg(k), '{}') into v_keys
    from jsonb_object_keys(v_patch) k
    where k in ('burn', 'eat', 'protein', 'carb', 'fat', 'weight');

    insert into entries (user_id, date) values (v_user, v_date) on conflict do nothing;

    update entries set
      burn    = case when v_patch ? 'burn'    then (v_patch ->> 'burn')::integer    else burn end,
      eat     = case when v_patch ? 'eat'     then (v_patch ->> 'eat')::integer     else eat end,
      protein = case when v_patch ? 'protein' then (v_patch ->> 'protein')::integer else protein end,
      carb    = case when v_patch ? 'carb'    then (v_patch ->> 'carb')::integer    else carb end,
      fat     = case when v_patch ? 'fat'     then (v_patch ->> 'fat')::integer     else fat end,
      weight  = case when v_patch ? 'weight'  then (v_patch ->> 'weight')::numeric  else weight end,
      -- Whatever was typed is yours now: an import won't touch it again.
      auto_fields = array(select unnest(auto_fields) except select unnest(v_keys)),
      updated_at = now()
    where user_id = v_user and date = v_date;

    delete from entries
    where user_id = v_user and date = v_date
      and burn is null and eat is null and protein is null
      and carb is null and fat is null and weight is null;
  end loop;
end;
$$;

revoke execute on function patch_entries(jsonb) from public, anon;
grant execute on function patch_entries(jsonb) to authenticated;

-- ── The import ───────────────────────────────────────────────────────────────────────────────

-- A JSON number inside [lo, hi], rounded; anything else is null — an out-of-range or malformed
-- value is skipped, never clamped into range.
create or replace function ingest_int(p_value jsonb, p_lo integer, p_hi integer) returns integer
language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(p_value) = 'number'
      and round((p_value #>> '{}')::numeric) between p_lo and p_hi
    then round((p_value #>> '{}')::numeric)::integer
  end;
$$;

create or replace function ingest_weight(p_value jsonb) returns numeric
language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(p_value) = 'number' and (p_value #>> '{}')::numeric between 20 and 400
    then round((p_value #>> '{}')::numeric, 2)
  end;
$$;

revoke execute on function ingest_int(jsonb, integer, integer) from public, anon, authenticated;
revoke execute on function ingest_weight(jsonb) from public, anon, authenticated;

-- Called by /api/health/ingest with the anon key: the sync key is the credential, so this is
-- SECURITY DEFINER and resolves the user from the key itself.
-- p_days: [{"date":"2026-12-13","active_kcal":281,"basal_kcal":1470,"dietary_kcal":2210,
--           "protein_g":160,"carb_g":210,"fat_g":70,"weight_kg":75.5}, …]
-- A key that's absent leaves that number as it was; each day sent replaces what was stored for
-- it (an export carries the day's totals so far, so re-sending a day is safe).

create or replace function ingest_health(p_token text, p_days jsonb) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user    uuid;
  v_resting integer;
  v_day     jsonb;
  v_date    date;
  v_h       health_days%rowtype;
  v_e       entries%rowtype;
  v_burn    integer;
  v_auto    text[];
  v_days    integer := 0;
  v_changed integer := 0;
begin
  select user_id into v_user
  from api_tokens
  where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
    and revoked_at is null;
  if v_user is null then
    raise exception 'invalid sync key' using errcode = '28000';
  end if;

  if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) > 62 then
    raise exception 'days must be an array of at most 62 days' using errcode = '22023';
  end if;

  update api_tokens set last_used_at = now()
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');

  select resting_kcal into v_resting from profiles where user_id = v_user;

  for v_day in select value from jsonb_array_elements(p_days) loop
    v_date := (v_day ->> 'date')::date;
    -- Only recent days: an export of years of history shouldn't rewrite them.
    continue when v_date is null or v_date < current_date - 120 or v_date > current_date + 1;
    v_days := v_days + 1;

    insert into health_days (user_id, date) values (v_user, v_date) on conflict do nothing;
    update health_days set
      active_kcal  = case when v_day ? 'active_kcal'  then ingest_int(v_day -> 'active_kcal', 0, 20000)  else active_kcal end,
      basal_kcal   = case when v_day ? 'basal_kcal'   then ingest_int(v_day -> 'basal_kcal', 0, 20000)   else basal_kcal end,
      dietary_kcal = case when v_day ? 'dietary_kcal' then ingest_int(v_day -> 'dietary_kcal', 0, 20000) else dietary_kcal end,
      protein_g    = case when v_day ? 'protein_g'    then ingest_int(v_day -> 'protein_g', 0, 2000)     else protein_g end,
      carb_g       = case when v_day ? 'carb_g'       then ingest_int(v_day -> 'carb_g', 0, 2000)        else carb_g end,
      fat_g        = case when v_day ? 'fat_g'        then ingest_int(v_day -> 'fat_g', 0, 2000)         else fat_g end,
      weight_kg    = case when v_day ? 'weight_kg'    then ingest_weight(v_day -> 'weight_kg')           else weight_kg end,
      updated_at = now()
    where user_id = v_user and date = v_date
    returning * into v_h;

    v_burn := case
      when v_resting is not null and v_h.active_kcal is not null
        and v_resting + v_h.active_kcal <= 20000
      then v_resting + v_h.active_kcal
    end;

    insert into entries (user_id, date) values (v_user, v_date) on conflict do nothing;
    select * into v_e from entries where user_id = v_user and date = v_date for update;
    v_auto := v_e.auto_fields;

    -- A column is ours to set when it's blank or was set by an earlier import.
    if v_burn is not null and (v_e.burn is null or 'burn' = any(v_auto)) then
      v_e.burn := v_burn; v_auto := array(select distinct unnest(array_append(v_auto, 'burn')));
    end if;
    if v_h.dietary_kcal is not null and (v_e.eat is null or 'eat' = any(v_auto)) then
      v_e.eat := v_h.dietary_kcal; v_auto := array(select distinct unnest(array_append(v_auto, 'eat')));
    end if;
    if v_h.protein_g is not null and (v_e.protein is null or 'protein' = any(v_auto)) then
      v_e.protein := v_h.protein_g; v_auto := array(select distinct unnest(array_append(v_auto, 'protein')));
    end if;
    if v_h.carb_g is not null and (v_e.carb is null or 'carb' = any(v_auto)) then
      v_e.carb := v_h.carb_g; v_auto := array(select distinct unnest(array_append(v_auto, 'carb')));
    end if;
    if v_h.fat_g is not null and (v_e.fat is null or 'fat' = any(v_auto)) then
      v_e.fat := v_h.fat_g; v_auto := array(select distinct unnest(array_append(v_auto, 'fat')));
    end if;
    if v_h.weight_kg is not null and (v_e.weight is null or 'weight' = any(v_auto)) then
      v_e.weight := v_h.weight_kg; v_auto := array(select distinct unnest(array_append(v_auto, 'weight')));
    end if;

    update entries set
      burn = v_e.burn, eat = v_e.eat, protein = v_e.protein,
      carb = v_e.carb, fat = v_e.fat, weight = v_e.weight,
      auto_fields = v_auto,
      updated_at = now()
    where user_id = v_user and date = v_date
      and (auto_fields is distinct from v_auto
        or (burn, eat, protein, carb, fat, weight)
           is distinct from (v_e.burn, v_e.eat, v_e.protein, v_e.carb, v_e.fat, v_e.weight));
    if found then v_changed := v_changed + 1; end if;

    -- Nothing imported for a day that had no row: don't leave an empty one behind.
    delete from entries
    where user_id = v_user and date = v_date
      and burn is null and eat is null and protein is null
      and carb is null and fat is null and weight is null;
  end loop;

  return jsonb_build_object('days', v_days, 'changed', v_changed);
end;
$$;

revoke execute on function ingest_health(text, jsonb) from public;
grant execute on function ingest_health(text, jsonb) to anon, authenticated;
