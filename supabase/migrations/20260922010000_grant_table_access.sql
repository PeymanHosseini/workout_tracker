-- Let signed-in requests reach the tables at all.
--
-- Supabase grants the API roles access to anything created by the `postgres` role, but
-- `supabase db push` applies migrations as a temporary role, so tables created that way have no
-- grants and every request answers `403` — even with the right session and the right policies.
--
-- Grants are the coarse gate ("may this role touch this table"); the RLS policies decide which
-- rows. Both have to allow it. `anon` is deliberately left out: nothing is readable before
-- signing in, and the sign-in itself goes through GoTrue, not through these tables.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;

grant all privileges on all tables in schema public to service_role;

grant usage, select on all sequences in schema public to authenticated, service_role;

-- Tables added later by a migration inherit the same treatment.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

alter default privileges in schema public grant all privileges on tables to service_role;

-- The sign-up trigger's function stays off the API (see 20260922000000_tighten_policies.sql);
-- the grants above don't touch functions, but be explicit in case a later grant is broader.
revoke execute on function handle_new_user() from public, anon, authenticated;
