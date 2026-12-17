-- 073: product_events — first-party product measurement (variant A).
--
-- Written ONLY by the server (service role) through /api/alerts?view=events,
-- which resolves identity itself, allow-lists event names and props, and
-- rate-limits anonymous visitors. Nothing in the browser can read or write here:
-- RLS is on with no policies AND the browser roles hold no table privilege.
--
-- Privacy:
--  - user_id is set only for signed-in users and cascades on account deletion.
--  - Anonymous visitors are a hash of their client session token ('a:<32 hex>'),
--    never the raw token and never an IP.
--  - Rows are kept 90 days (cleanup_product_events, swept by the API).

create table if not exists public.product_events (
  id bigint generated always as identity primary key,
  event text not null check (event ~ '^[a-z_]{1,40}$'),
  user_id uuid null references auth.users (id) on delete cascade,
  visitor_key text not null check (char_length(visitor_key) between 1 and 64),
  props jsonb not null default '{}'::jsonb
    check (jsonb_typeof(props) = 'object' and pg_column_size(props) <= 2048),
  created_at timestamptz not null default now()
);

comment on table public.product_events
  is 'First-party product events (allow-listed by server-utils/productEventsApi.js). Service role only; 90-day retention.';

-- Funnel queries read by time window, optionally per event.
create index if not exists product_events_created_at_idx on public.product_events (created_at);
create index if not exists product_events_event_created_at_idx on public.product_events (event, created_at);
-- The FK cascade on account deletion must not scan the table.
create index if not exists product_events_user_id_idx on public.product_events (user_id) where user_id is not null;

alter table public.product_events enable row level security;

revoke all on table public.product_events from public;
revoke all on table public.product_events from anon;
revoke all on table public.product_events from authenticated;
grant select, insert, delete on table public.product_events to service_role;

-- Bounded retention sweep, same shape as cleanup_daily_access (071).
-- security invoker: service_role already holds select/delete, so the function
-- needs no elevated rights, and an empty search_path pins every reference.
create or replace function public.cleanup_product_events(
  p_retention_days integer default 90,
  p_max_rows integer default 1000
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cutoff timestamptz;
  v_count bigint;
begin
  -- coalesce + greatest: a null, zero or negative argument must never mean
  -- "delete everything"; null falls back to the 90-day default.
  v_cutoff := now() - make_interval(days => greatest(1, coalesce(p_retention_days, 90)));

  delete from public.product_events
  where id in (
    select id
    from public.product_events
    where created_at < v_cutoff
    order by created_at
    limit greatest(1, least(coalesce(p_max_rows, 1000), 5000))
  );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

comment on function public.cleanup_product_events(integer, integer)
  is 'Bounded deletion of product_events older than the retention window.';

revoke all on function public.cleanup_product_events(integer, integer) from public;
revoke all on function public.cleanup_product_events(integer, integer) from anon;
revoke all on function public.cleanup_product_events(integer, integer) from authenticated;
grant execute on function public.cleanup_product_events(integer, integer) to service_role;
