-- =============================================================================
-- link-preview: per-user daily lookup limit (counts only)
-- Paste into the Supabase SQL editor and run once. Creates one new table and one
-- function. No existing table is changed.
-- =============================================================================

-- 1. Counts table. No URLs, titles or results: only (user, UTC day, count).
create table public.link_preview_usage (
  user_id uuid    not null references auth.users (id) on delete cascade,
  day     date    not null,
  count   integer not null default 0 check (count >= 0),
  primary key (user_id, day)
);

-- RLS on, and deliberately NO policies: anon / authenticated keys can neither
-- read nor write rows through the Data API.
alter table public.link_preview_usage enable row level security;

-- Extra hardening: Supabase's default privileges grant table rights on new
-- public tables to anon / authenticated. RLS with no policies already blocks
-- every row; revoking the grants as well means even the table's existence
-- can't be queried through the API. The SECURITY DEFINER function below runs
-- as the table owner and is not affected.
revoke all on table public.link_preview_usage from anon, authenticated;

-- 2. Atomic "claim one lookup" function.
--    - The caller comes ONLY from auth.uid() (the JWT the request was made with).
--    - Increments today's (UTC) count only while it is below max_per_day, so the
--      stored count never goes past the limit.
--    - Returns true  = this lookup is allowed (count was incremented)
--              false = limit already reached for today (nothing changed)
--    - Raises an error (the Edge Function treats it as "unavailable") if there
--      is no signed-in caller or max_per_day is invalid.
create or replace function public.increment_link_preview_usage(max_per_day integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller    uuid := auth.uid();
  today     date := (pg_catalog.now() at time zone 'utc')::date;
  new_count integer;
begin
  if caller is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if max_per_day is null or max_per_day < 1 then
    raise exception 'invalid max_per_day' using errcode = '22023';
  end if;

  insert into public.link_preview_usage as u (user_id, day, count)
  values (caller, today, 1)
  on conflict (user_id, day) do update
    set count = u.count + 1
    where u.count < max_per_day
  returning u.count into new_count;

  -- No row returned = the conflicting row was already at the limit.
  return new_count is not null;
end;
$$;

-- 3. Execute rights: authenticated only.
--    Supabase's default privileges grant EXECUTE on new public functions to
--    anon, authenticated and service_role directly (not only via PUBLIC), so
--    each one is revoked explicitly before granting to authenticated.
revoke all on function public.increment_link_preview_usage(integer) from public;
revoke all on function public.increment_link_preview_usage(integer) from anon;
revoke all on function public.increment_link_preview_usage(integer) from service_role;
revoke all on function public.increment_link_preview_usage(integer) from authenticated;
grant execute on function public.increment_link_preview_usage(integer) to authenticated;


-- =============================================================================
-- Verification queries (read-only). Run after the block above.
-- =============================================================================

-- a) RLS is on and there are no policies (expect: true, 0)
-- select relrowsecurity from pg_class where oid = 'public.link_preview_usage'::regclass;
-- select count(*) from pg_policies where schemaname = 'public' and tablename = 'link_preview_usage';

-- b) Who can execute the function (expect only authenticated + the owner, postgres)
-- select grantee, privilege_type
--   from information_schema.routine_privileges
--  where routine_schema = 'public' and routine_name = 'increment_link_preview_usage';

-- c) Who has table rights (expect no anon / authenticated rows)
-- select grantee, privilege_type
--   from information_schema.role_table_grants
--  where table_schema = 'public' and table_name = 'link_preview_usage';

-- d) The function is SECURITY DEFINER with a fixed search_path
--    (expect prosecdef = true, proconfig = {search_path=""})
-- select prosecdef, proconfig from pg_proc
--  where oid = 'public.increment_link_preview_usage(integer)'::regprocedure;

-- e) The FK really is ON DELETE CASCADE (expect confdeltype = 'c')
-- select conname, confdeltype from pg_constraint
--  where conrelid = 'public.link_preview_usage'::regclass and contype = 'f';


-- =============================================================================
-- Rollback (only if you want to remove the feature completely)
-- =============================================================================
-- drop function if exists public.increment_link_preview_usage(integer);
-- drop table if exists public.link_preview_usage;
