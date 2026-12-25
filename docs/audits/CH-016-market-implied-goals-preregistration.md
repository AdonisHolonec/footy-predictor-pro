# CH-016 — Goal markets implied by the prices (pre-registration)

**Status:** PRE-REGISTERED 2026-12-25. Runs offline on predictions saved from 2026-12-26.
**What users see:** unchanged. No provider calls, no production code, no database change.
Changing the population, method, metric, looks or rule below after the start voids the test.

## 1. Question

> Are goal-market probabilities derived from the 1X2 and Over/Under 2.5 prices
> better than the ones we serve today?

Served goal probabilities are aligned to the fused 1X2, but no goals price enters them.

## 2. Method

For each stored prediction, using the odds saved in the same row:

1. Remove the margin: Shin for 1X2 (production's `shinImpliedProbs`), proportional for Over/Under 2.5.
2. Find the two expected-goals values that reproduce P(1) − P(2) and P(over 2.5).
3. Read both teams to score, over 1.5, over 2.5 and over 3.5 from that score
   distribution (`computeMatchProbs`, independent Poisson, low-score correction −0.10).

The −0.10 was chosen on public matches played before July 2016, not on our data.
Code: `server-utils/validation/marketImpliedGoals.js`. Nothing in production imports it; a test enforces that.

## 3. Evidence so far (retrospective, disclosed)

1,432 usable `FT` fixtures, kickoff before 2026-12-21, model weight 0.20. Brier,
implied minus served; negative means the implied value is better:

| market | difference | 95% (by date) |
|---|---|---|
| all four, averaged | −0.0069 | −0.0106 … −0.0035 |
| both teams to score | −0.0061 | −0.0108 … −0.0015 |
| over 1.5 | −0.0042 | −0.0064 … −0.0020 |
| over 2.5 | −0.0072 | −0.0127 … −0.0023 |
| over 3.5 | −0.0102 | −0.0157 … −0.0049 |

This comparison was designed after looking at the data, which is why a prospective test is needed.
It was replicated by two separate implementations (Python, then this one).

**Rejected at the same time:** a gradient-boosting model that learns the deviation from
the market (pi-ratings, Elo, goals, shots, rest). On 102,419 public matches from seasons
2016–2024, walk-forward, it changed 1X2 Brier by −0.00013 and over 2.5 by −0.00004 (interval
includes 0). Its 4,684 1X2 bets with claimed value returned −2.8% (s.e. 2.0). Not pursued.
xG and absences were not available in that data.

## 4. Population

Rows of `predictions_history` with:

- `saved_at` ≥ **2026-12-26T00:00:00Z** and before kickoff
- `match_status = 'FT'` with scores
- all four served probabilities present
- a 1X2 price and an Over/Under price at exactly 2.5, each with a margin between 0 and 25%

Every exclusion is counted and printed. Rows are not filtered by model weight: the
comparison is against whatever users were shown. A change to how goal probabilities are
computed or calibrated during the test ends it as VOID.

## 5. Metric

- **Primary:** per fixture, the Brier difference (implied − served) averaged over the four
  markets. Mean and 95% interval by resampling whole kickoff dates (2,000 resamples, fixed seed).
- **Guard:** the same interval for each market separately.

## 6. Looks

- First look: the **first 1,000** usable fixtures by kickoff. One extension: the **first 2,000**, only on HOLD.
- `scripts/evaluateMarketGoals.mjs` prints counts only before 1,000, and between looks repeats
  the earlier look on the same fixtures. Running it often changes nothing.

With the retrospective effect and date-level spread, 1,000 fixtures detect it about 9 times in 10.
At roughly 20 usable fixtures a day that is about 7 weeks; a provider outage pauses the clock.

## 7. Decision rule

1. **ADOPT** if the primary interval lies entirely below 0 and no single market's interval lies entirely above 0.
2. **STOP** if the primary mean is ≥ 0 at any look.
3. Otherwise **HOLD** at the first look, and **STOP** at the second.

ADOPT promotes nothing by itself. It means a separate proposal, approved by the owner, to
serve these probabilities.

## 8. What ADOPT would and would not mean

It would mean more accurate percentages, **not profit**. Probabilities taken from the
prices rarely show value against those same prices, so goal markets would show an edge
less often and more matches would have no pick.

## 9. Running it

```
node scripts/evaluateMarketGoals.mjs
```

Read-only; needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, or `--input rows.json`.
