# CH-015 — Lineup-time refresh, in shadow (pre-registration)

**Status:** RUNNING since 2026-12-25. Registered 2026-12-25.
**What users see:** unchanged. The refresh is stored beside the served prediction and shown nowhere.
Changing any number below after the first row is captured voids the test.

## 1. Question

> Is a prediction refreshed once both starting elevens are published better than
> the one users are being shown at that moment, by enough to justify building it?

**What this cannot answer.** It does not test whether lineups carry information.
PredictorV3 never looks at who starts (`missingKeyPlayers` is always 0). Only the
fact that a lineup is confirmed enters, through `SquadContext`'s confidence: about
0.005 percentage points in `tests/lineupShadowPipeline.test.js`, which pins both. The refresh differs through newer
odds, newer injuries and any re-read team data. The elevens are stored so that a
model that does use them can be tested later. CH-004 (player/XI) was rejected.

## 2. Expected effect (retrospective, disclosed)

Multiclass Brier, closing odds minus the odds saved with the prediction, margin
removed proportionally, `FT` fixtures with kickoff before 2026-10-18:

| closing odds captured | n | mean | sd | s.e. |
|---|---|---|---|---|
| ≤ 40 min before kickoff | 366 | −0.0010 | 0.0313 | 0.0016 |
| 40–90 min | 441 | +0.0001 | 0.0279 | 0.0013 |
| > 90 min | 524 | −0.0001 | 0.0349 | 0.0015 |
| all | 1,331 | −0.0003 | 0.0317 | 0.0009 |

None differs from zero. The market is 90% of the served probability (CH-013), so
this is roughly the size to expect. **A null result is the likely outcome.**

## 3. Population

Rows of `lineup_shadow_predictions` with `experiment = 'CH-015'` and:

- `complete` (every input was read)
- `served_model_version = refreshed_model_version` and equal blend weights, so
  that a model change is never counted as a refresh effect
- the fixture ended `FT` with scores in `predictions_history`

Exclusions are counted and reported. Only the first capture per fixture exists.

## 4. Metrics

- **Primary:** paired 3-class Brier difference per fixture,
  `d = B(refreshed) − B(served)`; mean and 95% CI by normal approximation.
- **Robustness (must agree in sign):** bootstrap over kickoff dates, 2,000 resamples.
- **Reported only:** the same difference against the captured market alone; share
  of fixtures whose Recommended pick changed or fell below the display floor;
  capture coverage; minutes to kickoff; age of the served prediction.

## 5. Looks

- First look at **n ≥ 1,500**. One extension to **n ≥ 3,000**, only on HOLD.
- No other interim looks at outcomes. Coverage and call usage may be checked any time.

At sd 0.0317 the CI half-widths are about ±0.0016 and ±0.0011. At 15–25 captures
per day the first look is roughly 2–3½ months away.

## 6. Decision rule

1. **BUILD** if the mean `d` < 0 with its 95% CI excluding 0 and the bootstrap agrees in sign.
2. **STOP** if the mean `d` ≥ 0 at any permitted look.
3. Otherwise **HOLD**. HOLD at the first look triggers the extension; HOLD at the extension means **STOP**.

BUILD means a separate proposal for the user-facing feature. It promotes nothing.

## 7. Cost ceilings

- At most **300** provider calls per UTC day, counted per request, retries included.
- No calls once the account has used **5,000** that day; Predict's own soft stop is at 6,000.
- A fixture is not started with fewer than 10 calls left. The environment can lower these limits, not raise them.

## 8. Activation

In this order, each a separate decision by the owner:

1. merge (the code is off by default);
2. apply migration 076;
3. set `LINEUP_SHADOW_ENABLED=1` in production and redeploy.

Stop at any time by removing the variable and redeploying. Filled in once, at activation:

- env set at: **2026-12-25T10:35:49Z** (`LINEUP_SHADOW_ENABLED`, sensitive, production)
- production deployment: **`dpl_rCfK5FWGKMsc65wERakfWFZ1rYLR`** (redeploy of main `0ff05eaf`), Ready 2026-12-25T10:38:15Z
- migration 076 applied by the Supabase integration on merge

## 9. Reference query

```sql
with r as (
  select s.*, h.score_home > h.score_away as h1, h.score_home = h.score_away as hx, h.score_home < h.score_away as h2
  from lineup_shadow_predictions s
  join predictions_history h using (fixture_id)
  where s.experiment = 'CH-015' and s.complete
    and s.served_model_version = s.refreshed_model_version
    and s.served_blend_weight = s.refreshed_blend_weight
    and h.match_status = 'FT' and h.score_home is not null and h.score_away is not null),
d as (
  select kickoff_at::date as day,
         power(refreshed_p1 / 100 - h1::int, 2) + power(refreshed_px / 100 - hx::int, 2) + power(refreshed_p2 / 100 - h2::int, 2)
       - power(served_p1 / 100 - h1::int, 2) - power(served_px / 100 - hx::int, 2) - power(served_p2 / 100 - h2::int, 2) as d
  from r)
select count(*) n, avg(d) mean_d, stddev(d) / sqrt(count(*)) se, count(distinct day) days from d;
```
