-- 074: product_events summary for the admin funnel.
--
-- Aggregates only: the admin endpoint (GET /api/alerts?view=events&scope=admin,
-- assertAdmin first) receives counts, never rows, so no visitor key or user id
-- ever leaves the database through this path, and the nano instance's egress
-- stays at a few hundred bytes per read.
--
-- Both functions are service-role only, run with the caller's rights
-- (service_role already reads product_events) and pin an empty search_path.
-- The window is clamped to 1..90 days (the table's retention); null means 30.
--
-- Known limit: an anonymous visitor who signs in mid-session becomes a new
-- visitor_key ('a:…' -> 'u:…'), so a funnel crossing sign-in undercounts.

create or replace function public.product_events_totals(p_days integer default 30)
returns table (event text, events bigint, visitors bigint, signed_in_visitors bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.event,
    count(*)::bigint,
    count(distinct e.visitor_key)::bigint,
    count(distinct e.visitor_key) filter (where e.user_id is not null)::bigint
  from public.product_events e
  where e.created_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 90))
  group by e.event
  order by e.event;
$$;

comment on function public.product_events_totals(integer)
  is 'Per-event totals (events, distinct visitors, signed-in visitors) over the last p_days (1..90).';

-- Strict funnel: step k counts the visitors who did steps 1..k (in any order)
-- inside the window. At most 8 steps; every step is returned, zero included.
create or replace function public.product_events_funnel(p_steps text[], p_days integer default 30)
returns table (step integer, event text, visitors bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      coalesce(p_steps, '{}'::text[]) as s,
      least(greatest(coalesce(p_days, 30), 1), 90) as d
  ),
  steps as (
    select i::integer as step, p.s[i] as event, p.s[1:i] as prefix
    from params p, generate_series(1, least(coalesce(array_length(p.s, 1), 0), 8)) as i
  ),
  per_visitor as (
    select e.visitor_key, array_agg(distinct e.event) as evs
    from public.product_events e, params p
    where e.created_at >= now() - make_interval(days => p.d)
      and e.event = any (p.s)
    group by e.visitor_key
  )
  select st.step, st.event, count(v.visitor_key) filter (where st.prefix <@ v.evs)::bigint
  from steps st
  left join per_visitor v on true
  group by st.step, st.event
  order by st.step;
$$;

comment on function public.product_events_funnel(text[], integer)
  is 'Strict funnel over product_events: visitors per step who also did every earlier step, last p_days (1..90).';

revoke all on function public.product_events_totals(integer) from public, anon, authenticated;
revoke all on function public.product_events_funnel(text[], integer) from public, anon, authenticated;
grant execute on function public.product_events_totals(integer) to service_role;
grant execute on function public.product_events_funnel(text[], integer) to service_role;
