-- 075: push_subscriptions — Web Push endpoints per browser.
--
-- Written ONLY by the server (service role) through /api/alerts?view=push, which
-- resolves the user from the session, allow-lists the push-service hosts and
-- caps subscriptions per account. Nothing in the browser can read or write here:
-- RLS is on with no policies AND the browser roles hold no table privilege.
--
-- One row per endpoint (one browser profile). Re-subscribing the same browser
-- under another account moves the row (upsert on endpoint), so a shared device
-- never notifies the previous user. A dead endpoint (404/410 from the push
-- service) is deleted by the sender.

create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique
    check (endpoint ~ '^https://' and char_length(endpoint) <= 1024),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 64),
  failure_count integer not null default 0 check (failure_count >= 0),
  last_success_at timestamptz null,
  created_at timestamptz not null default now()
);

comment on table public.push_subscriptions
  is 'Web Push subscriptions (one per browser endpoint). Service role only; written by server-utils/push.';

-- The dispatcher reads per user; the FK cascade must not scan the table.
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

revoke all on table public.push_subscriptions from public;
revoke all on table public.push_subscriptions from anon;
revoke all on table public.push_subscriptions from authenticated;
grant select, insert, update, delete on table public.push_subscriptions to service_role;

-- The dispatch log (007) learns the push channel, so the same fixture can be
-- reported once by email and once by push without the unique key colliding.
do $$
declare
  v_name text;
begin
  select c.conname into v_name
  from pg_constraint c
  where c.conrelid = 'public.notification_dispatch_log'::regclass
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%channel%';
  if v_name is not null then
    execute format('alter table public.notification_dispatch_log drop constraint %I', v_name);
  end if;
end;
$$;

alter table public.notification_dispatch_log
  add constraint notification_dispatch_log_channel_check check (channel in ('email', 'push'));
