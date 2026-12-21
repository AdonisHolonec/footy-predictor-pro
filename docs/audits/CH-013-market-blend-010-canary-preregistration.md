# CH-013 — Market blend weight 0.10 canary (pre-registration)

**Status:** PRE-REGISTERED. Registered 2026-12-21, before activation.
**Change under test:** production env `MODEL_MARKET_BLEND_WEIGHT` 0.20 → **0.10**
(model share of the 1X2 model/market blend; see `getModelMarketBlendWeight`).
Changing any number below after activation voids the test.

## 1. Why

0.20 was promoted on 2026-12-20 (PR #305) after its canary beat the legacy
per-league weights by −0.0296 Brier on 1,421 fixtures. A retrospective sweep on
those same canary rows shows Brier falling monotonically as the model share drops:

| model share | 08-28 → 09-19 (n=564) | 09-20 → 12-20 (n=868) |
|---|---|---|
| 0.20 | 0.5932 | 0.5261 |
| 0.10 | 0.5912 | 0.5216 |
| 0 (market) | 0.5903 | 0.5183 |

That sweep was not pre-registered, so it motivates this test but cannot replace it.
0.10 is the cautious step; 0 (market-only) is a separate, later decision.

## 2. Population

Every `predictions_history` row with:

- `kickoff_at` ≥ the activation time recorded in §7
- `match_status = 'FT'`, scores present, all three 1X2 odds > 1
- `raw_payload.evaluation.marketBlendWeight = 0.1` and `modelMeta.activeModel = 'E'`
- `calibratedProbs1x2Pct` present

Rows at any other weight are excluded and counted.

## 3. Counterfactuals (exact, per row)

Served `s = 0.1·c + 0.9·M`, so the market leg is `M = (s − 0.1·c) / 0.9`.
Sanity gate before any verdict: every `M` triple sums to 1 within 1e-9, with no
component below −0.005. If the gate fails, the test is VOID.

- Control (0.20): `0.2·c + 0.8·M`
- Reported only: market `M`, and the 0.05 / 0 sweeps (inputs for a later test).

## 4. Metrics

- **Primary:** paired 3-class Brier difference per row, `d = B(0.10) − B(0.20)`.
  Mean and 95% CI by normal approximation.
- **Robustness (must agree in sign):** date-clustered bootstrap over kickoff
  dates, 2,000 resamples.
- **Secondary:** top-pick ECE (10 bins) for 0.10 vs 0.20; top-pick accuracy.

## 5. Looks

- First look at **n ≥ 300** rows. One extension to **n ≥ 600**, only if HOLD.
- No other interim looks. A provider outage (a `history_sync_log` row with
  `provider_unavailable`) pauses the clock; it does not lower n.

At the retrospective per-row sd (~0.023), n = 300 gives a CI half-width of about
±0.0026, against an expected effect of −0.002 to −0.0045.

## 6. Decision rule

1. **PROMOTE 0.10** (make it the code default, as PR #305 did for 0.20): the mean
   `d` < 0 with its 95% CI excluding 0, the bootstrap agreeing in sign, and the
   top-pick ECE not worse than 0.20's by more than 2 pp.
2. **ROLLBACK to 0.20:** the mean `d` ≥ +0.002 with its CI excluding 0, or the
   top-pick ECE worse by more than 3 pp.
3. Otherwise **HOLD**. HOLD at the first look triggers the single extension. HOLD
   at the extension means **ROLLBACK** (no gain shown, so keep the promoted 0.20).

**Rollback** = `vercel env update MODEL_MARKET_BLEND_WEIGHT production` back to
`0.20` plus a redeploy. Unsetting the env also returns 0.20, the code default
since PR #305.

## 7. Activation record

Filled in once, by the activation commit, and never edited afterwards:

- env changed at: **2026-12-21T00:24:06Z** (`vercel env update`, sensitive, production)
- production deployment: **`dpl_DG1KtC1NGHa1jfD6RrvDzvisrHkr`** (redeploy of `dpl_3MBap52fyMjUkjeuo1Q8C5s2TCJE`, main `8cb45a06`), Ready and aliased by 2026-12-21T00:30Z
- population start (for §2): **kickoff_at ≥ 2026-12-21T00:30:00Z**; the `marketBlendWeight = 0.1` filter is what admits a row. The first such row is checked at the first look, not recorded here.
