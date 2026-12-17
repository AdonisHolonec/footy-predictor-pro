-- Per-user match watchlist, synced across devices.
--
-- Until now the watchlist lived only in localStorage (useUiPrefs), so it vanished
-- on another device or browser. This table is its server copy.
--
-- WRITTEN BY THE BROWSER, NOT BY AN API ROUTE. The Hobby plan is at its 12-function
-- ceiling, so the client writes through PostgREST with the user's own JWT and
-- RLS IS the access control: a user can only see, add and remove their own rows.
-- There is no UPDATE grant: a row is either present or absent.
--
-- Verified by tests/integration/userWatchlistRls.db.test.js against real Postgres.

create table if not exists public.user_watchlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  fixture_id bigint not null check (fixture_id > 0),
  created_at timestamptz not null default now(),
  constraint user_watchlist_pkey primary key (user_id, fixture_id)
);

comment on table public.user_watchlist is
  'Matches a user follows (watchlist). Owner-only via RLS; written directly by the browser.';

-- Newest first for the one read the client makes.
create index if not exists user_watchlist_user_created_idx
  on public.user_watchlist (user_id, created_at desc);

alter table public.user_watchlist enable row level security;

revoke all on public.user_watchlist from anon, authenticated;
grant select, insert, delete on public.user_watchlist to authenticated;

drop policy if exists "users_read_own_watchlist" on public.user_watchlist;
create policy "users_read_own_watchlist"
  on public.user_watchlist
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "users_add_own_watchlist" on public.user_watchlist;
create policy "users_add_own_watchlist"
  on public.user_watchlist
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "users_remove_own_watchlist" on public.user_watchlist;
create policy "users_remove_own_watchlist"
  on public.user_watchlist
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Bound the table per user: the client keeps 80 (and deletes what it evicts), the
-- database refuses past 200 so a scripted client cannot grow it without limit.
--  - A row that already exists is let through: ON CONFLICT DO NOTHING then makes the
--    re-add a no-op instead of a "limit reached" error at the cap.
--  - The per-user advisory lock serialises concurrent inserts of ONE user, so two
--    parallel requests cannot both count 199 and land at 201.
-- The count uses the primary-key prefix, so it stays cheap.
create or replace function public.user_watchlist_enforce_cap()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if exists (
    select 1 from public.user_watchlist w
    where w.user_id = new.user_id and w.fixture_id = new.fixture_id
  ) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('user_watchlist:' || new.user_id::text, 0));
  if (select count(*) from public.user_watchlist w where w.user_id = new.user_id) >= 200 then
    raise exception 'watchlist limit reached' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists user_watchlist_cap on public.user_watchlist;
create trigger user_watchlist_cap
  before insert on public.user_watchlist
  for each row execute function public.user_watchlist_enforce_cap();
