-- 076: CH-015 lineup-time shadow predictions (comparison-only).
--
-- One row per fixture: the prediction users were being shown when both starting
-- elevens were published, beside a PredictorV3 re-run on that moment's odds,
-- injuries and lineups. Written only by server-utils/lineupShadow; never read by
-- PredictorV3 or by any user-facing endpoint.
--
-- The served values are COPIED, not joined: predictions_history can be
-- re-predicted until kickoff, which would silently move the control arm.

create table if not exists public.lineup_shadow_predictions (
  experiment text not null,
  fixture_id bigint not null,
  league_id integer,
  kickoff_at timestamptz not null,
  captured_at timestamptz not null,
  complete boolean not null,
  provider_calls integer not null,

  served_saved_at timestamptz,
  served_model_version text,
  served_blend_weight numeric,
  served_p1 numeric,
  served_px numeric,
  served_p2 numeric,
  served_pick text,
  served_family text,
  served_odd numeric,

  refreshed_model_version text,
  refreshed_blend_weight numeric,
  refreshed_p1 numeric,
  refreshed_px numeric,
  refreshed_p2 numeric,
  refreshed_pick text,
  refreshed_family text,
  refreshed_odd numeric,
  refreshed_displayable boolean,

  market_home numeric,
  market_draw numeric,
  market_away numeric,
  market_books integer,

  lineups jsonb not null,
  injuries_count integer,

  primary key (experiment, fixture_id),
  constraint lineup_shadow_prematch check (captured_at < kickoff_at)
);

create index if not exists lineup_shadow_predictions_kickoff_idx
  on public.lineup_shadow_predictions (kickoff_at);

alter table public.lineup_shadow_predictions enable row level security;
drop policy if exists "service_only_lineup_shadow_predictions" on public.lineup_shadow_predictions;
create policy "service_only_lineup_shadow_predictions"
  on public.lineup_shadow_predictions for all using (false);

revoke all on public.lineup_shadow_predictions from anon, authenticated;
grant select, insert, update, delete on public.lineup_shadow_predictions to service_role;

comment on table public.lineup_shadow_predictions is
  'CH-015 shadow: served prediction vs a lineup-time PredictorV3 re-run (service_role only). Never consumed by the product.';
comment on column public.lineup_shadow_predictions.complete is
  'False when an input could not be read (call budget or provider failure); excluded from the evaluation.';
