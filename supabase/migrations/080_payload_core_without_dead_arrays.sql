-- 080: payload_core also leaves out valueEngine.positiveMarkets and negativeMarkets.
--
-- Matches predicted before 2026-10-21 still carry both arrays: up to ~120 KB a match, each
-- a verbatim subset of valueEngine.markets, read by nothing (server-utils/valueEngineTransport.js).
--
-- LOCKS: 079 added a column, so reads waited for its whole fill (~80 s). Nothing here may
-- take a lock that conflicts with reading. Disabling a trigger blocks writers only.
--
-- ROLLBACK: restore the function body from 079. The arrays remain in raw_payload.

create or replace function public.set_predictions_history_payload_core()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.payload_core = case
    when jsonb_typeof(new.raw_payload) = 'object' then
      new.raw_payload #- '{valueEngine,markets}' #- '{valueEngine,positiveMarkets}' #- '{valueEngine,negativeMarkets}'
  end;
  return new;
end;
$$;

do $$
declare
  v_last bigint := 0;
  v_ids bigint[];
begin
  -- updated_at must not move: it decides which copy of a match is newer.
  alter table public.predictions_history disable trigger trg_predictions_history_updated_at;
  loop
    select array_agg(fixture_id order by fixture_id) into v_ids
      from (
        select fixture_id from public.predictions_history
         where fixture_id > v_last
         order by fixture_id limit 100
      ) page;
    exit when v_ids is null;
    update public.predictions_history
       set payload_core = payload_core #- '{valueEngine,positiveMarkets}' #- '{valueEngine,negativeMarkets}'
     where fixture_id = any (v_ids)
       and payload_core->'valueEngine' ?| array['positiveMarkets', 'negativeMarkets'];
    v_last := v_ids[array_upper(v_ids, 1)];
  end loop;
  alter table public.predictions_history enable trigger trg_predictions_history_updated_at;
end;
$$;
