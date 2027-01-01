-- 079: predictions_history.payload_core — the stored document without valueEngine.markets.
--
-- On 2027-01-01 the database stopped answering for six hours. The instance has about
-- 410 MB of memory and was already swapping three minutes after its restart.
--
-- raw_payload averages 190 KB per match, and one array, valueEngine.markets, is 148 KB of
-- it. Statistics, calibration and the nightly jobs read small blocks of the document
-- (`raw_payload->evaluation`), but Postgres has to unpack all 190 KB to reach any of them,
-- once per path and row. None of those readers uses the markets array.
--
-- WHY A TRIGGER: the copy is made where the document is written, so no writer can forget
-- it. A generated column would say the same, but adding one rewrites the whole 167 MB
-- table under an exclusive lock, on the server that has just run out of room.
--
-- THE CONTRACT: every path of raw_payload exists here with the same value, except
-- valueEngine.markets. A reader that needs that array must read raw_payload.
--
-- DEPLOY ORDER: safe ahead of any reader. Nothing selects this column yet.
-- ROLLBACK:
--   drop trigger if exists trg_predictions_history_payload_core on public.predictions_history;
--   drop function if exists public.set_predictions_history_payload_core();
--   alter table public.predictions_history drop column if exists payload_core;

alter table public.predictions_history
  add column if not exists payload_core jsonb;

comment on column public.predictions_history.payload_core is
  'raw_payload without valueEngine.markets, kept by trigger. For readers of document blocks; never written by the application.';

create or replace function public.set_predictions_history_payload_core()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.payload_core = case
    when jsonb_typeof(new.raw_payload) = 'object' then new.raw_payload #- '{valueEngine,markets}'
  end;
  return new;
end;
$$;

revoke all on function public.set_predictions_history_payload_core() from public, anon, authenticated;

drop trigger if exists trg_predictions_history_payload_core on public.predictions_history;
create trigger trg_predictions_history_payload_core
  before insert or update of raw_payload on public.predictions_history
  for each row execute function public.set_predictions_history_payload_core();

-- Existing rows. updated_at must not move: it decides which copy of a match is newer.
do $$
declare
  v_last bigint := 0;
  v_ids bigint[];
begin
  alter table public.predictions_history disable trigger trg_predictions_history_updated_at;
  loop
    select array_agg(fixture_id order by fixture_id) into v_ids
      from (
        select fixture_id from public.predictions_history
         where fixture_id > v_last and payload_core is null and jsonb_typeof(raw_payload) = 'object'
         order by fixture_id limit 100
      ) page;
    exit when v_ids is null;
    update public.predictions_history
       set payload_core = raw_payload #- '{valueEngine,markets}'
     where fixture_id = any (v_ids);
    v_last := v_ids[array_upper(v_ids, 1)];
  end loop;
  alter table public.predictions_history enable trigger trg_predictions_history_updated_at;
end;
$$;
