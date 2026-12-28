-- 078: free ULTRA days for new accounts, for a limited number of them.
--
-- The days are a row in time_grants (061, source 'promo_campaign'), so entitlement, the
-- plan card and every gate already understand them, and Stripe never sees them.
--
-- Given when the email is CONFIRMED, not at sign-up: an address nobody owns must not use
-- up a place. Confirmation is written on auth.users, so that is where the trigger sits.
-- Whatever goes wrong here, the account is still created: losing the bonus is fixable by
-- hand, a sign-up that fails is not.

create table if not exists public.signup_campaigns (
  code text primary key check (code ~ '^[a-z0-9-]{1,40}$'),
  days integer not null check (days > 0),
  max_users integer not null check (max_users > 0),
  -- Only accounts created from here on are new.
  starts_at timestamptz not null default now(),
  ends_at timestamptz null,
  enabled boolean not null default true
);

comment on table public.signup_campaigns is
  'Sign-up offers: `days` of ULTRA for the first `max_users` confirmed accounts created since starts_at. Set enabled = false to stop one.';

alter table public.signup_campaigns enable row level security;
revoke all on table public.signup_campaigns from public, anon, authenticated;
grant select, insert, update on table public.signup_campaigns to service_role;

-- Places taken are counted from the ledger, revoked grants included: a place is used once.
create index if not exists time_grants_promo_reference_idx
  on public.time_grants (reference_id) where source = 'promo_campaign';

insert into public.signup_campaigns (code, days, max_users)
values ('ultra-14', 14, 50)
on conflict (code) do nothing;

create or replace function public.grant_signup_campaign()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign public.signup_campaigns%rowtype;
  v_email text := public.referral_normalize_email(new.email);
begin
  if new.email_confirmed_at is null then return new; end if;
  if tg_op = 'UPDATE' and old.email_confirmed_at is not null then return new; end if;
  -- Test accounts (server-utils/testAccounts.js) are not people.
  if v_email is null or v_email like '%.test' then return new; end if;

  begin
    -- FOR UPDATE: two confirmations at the last place wait for each other here.
    select c.* into v_campaign
      from public.signup_campaigns c
     where c.enabled
       and c.starts_at <= new.created_at
       and (c.ends_at is null or c.ends_at > now())
     order by c.starts_at desc
     limit 1
       for update;
    if not found then return new; end if;

    if (select count(*) from public.time_grants g
         where g.source = 'promo_campaign' and g.reference_id = v_campaign.code) >= v_campaign.max_users then
      return new;
    end if;

    -- One per person: name+1@ and n.ame@gmail.com are the same inbox (062).
    if exists (
      select 1
        from public.time_grants g
        join auth.users u on u.id = g.user_id
       where g.source = 'promo_campaign'
         and g.reference_id = v_campaign.code
         and public.referral_normalize_email(u.email) = v_email
    ) then
      return new;
    end if;

    perform public.grant_bonus_days(
      new.id, v_campaign.days, 'promo_campaign',
      'promo:' || v_campaign.code || ':' || new.id::text, v_campaign.code
    );
  exception when others then
    raise warning 'grant_signup_campaign failed for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.grant_signup_campaign() from public, anon, authenticated;

drop trigger if exists on_auth_user_confirmed_campaign on auth.users;
create trigger on_auth_user_confirmed_campaign
after insert or update of email_confirmed_at on auth.users
for each row execute function public.grant_signup_campaign();

/*
  The latest campaign and the places left, for the public pages and the admin panel.
  Counts only; read through the server, never by the browser.
*/
create or replace function public.signup_campaign_status()
returns table (code text, days integer, max_users integer, seats_left integer, open boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.code, c.days, c.max_users, s.seats_left,
         (c.enabled and c.starts_at <= now() and (c.ends_at is null or c.ends_at > now()) and s.seats_left > 0)
    from public.signup_campaigns c
   cross join lateral (
     select greatest(0, c.max_users - count(*))::integer as seats_left
       from public.time_grants g
      where g.source = 'promo_campaign' and g.reference_id = c.code
   ) s
   order by c.starts_at desc
   limit 1;
$$;

revoke all on function public.signup_campaign_status() from public, anon, authenticated;
grant execute on function public.signup_campaign_status() to service_role;
