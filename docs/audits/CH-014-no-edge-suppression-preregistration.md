# CH-014 — "No edge" suppression of Corners, Shots and Double Chance (pre-registration)

> **VOID for Corners and Shots, 2026-12-27.** The probabilities behind them were corrected before the
> first look, by decision of the product owner. See SIDE-001-corners-and-shots-estimates.md.

**Status:** PRE-REGISTERED, not yet evaluated. Registered 2026-12-25.
**Production changes in this document:** none. Changing any number below after
the first evaluation row is saved voids the test.

## 1. Question

The selector takes the highest probability across families, so the families that
overstate theirs win the slot. Flat 1-unit stakes at `recommended_odd`,
kickoff 2026-09-11 → 2026-12-20:

| group | n | mean profit per pick | sd | 95% CI |
|---|---|---|---|---|
| Corners + Shots + Double Chance | 718 | −0.128 | 0.634 | [−0.175, −0.082] |
| every other family | 373 | +0.031 | 0.627 | [−0.033, +0.095] |

The split was chosen **after** seeing these results. It motivates the test and
cannot support it.

> Do Recommended picks in these three families lose money on new fixtures, so
> that showing "No edge" instead would be better for the user?

Product decision taken 2026-12-25: days with few picks, or none, are acceptable.

## 2. Population

`predictions_history` rows with:

- `saved_at >= 2026-12-26T00:00:00Z`
- `validation in ('win','loss','push','half_win','half_loss')`
- `recommended_market_valid is not false`
- `recommended_odd between 1.25 and 10` (display floor; feed-error ceiling, as in
  `server-utils/publicRecommendedRecord.js`). Rows above 10 are counted and reported.

## 3. Arms

- **Control:** every Recommended pick is published (today).
- **Challenger:** a pick whose family is `Corners`, `Shots` or `Double Chance`
  is not published. The fixture shows "No edge". The runner-up is **not**
  promoted: its performance as a replacement is a different, untested question.

The three families are one block. Per-family results are reported, not decided on.

## 4. Metrics

- **Primary:** mean flat-stake profit `d` of the suppressed picks, 95% CI by
  normal approximation (`payoutMultiplier − 1`).
- **Robustness (must agree in sign):** bootstrap over whole kickoff dates, 2,000 resamples.
- **Reported only:** ROI of the picks that stay, the difference between the
  groups, share of fixtures and of days left without a pick, results per family
  and per `marketBlendWeight` (CH-013 may change it mid-test).

## 5. Sample size and looks

- First look at **n ≥ 200** suppressed picks. One extension to **n ≥ 400**, only on HOLD.
- No other interim looks. A provider outage pauses the clock; it does not lower n.

At sd 0.634, n = 200 gives a half-width of ±0.088 against a retrospective effect of −0.128.

## 6. Decision rule

1. **ADOPT** if the mean `d` < 0 with its 95% CI excluding 0 and the bootstrap agrees in sign.
2. **REJECT** if the mean `d` ≥ 0 at any permitted look.
3. Otherwise **HOLD**. HOLD at the first look triggers the extension; HOLD at the extension means **REJECT**.

ADOPT shows that the suppressed picks lose. It does **not** show that the
remaining picks are profitable, and must not be communicated that way.

## 7. What adoption would and would not change

- **Would change:** eligibility for the Recommended slot, behind one env switch, in a separate PR.
- **Would not change:** PredictorV3, any probability, or the markets shown in match detail.
- **Return path:** a suppressed family becomes eligible again only through its own pre-registered test.
- CH-012 is unaffected: it judges the confidence shown for Corners and Shots, not whether they are picked.
  If both adopt, the CH-012 value still applies wherever the family is displayed.

## 8. Reference query

```sql
with p as (
  select kickoff_at::date d, recommended_family fam,
         recommended_family in ('Corners', 'Shots', 'Double Chance') suppressed,
         case validation when 'win' then recommended_odd - 1
                         when 'loss' then -1
                         when 'half_win' then (recommended_odd - 1) / 2
                         when 'half_loss' then -0.5
                         else 0 end profit
  from predictions_history
  where saved_at >= '2026-12-26T00:00:00Z'
    and validation in ('win', 'loss', 'push', 'half_win', 'half_loss')
    and recommended_market_valid is not false
    and recommended_odd between 1.25 and 10)
select suppressed, count(*) n, avg(profit) mean_profit,
       stddev(profit) / sqrt(count(*)) se, count(distinct d) days
from p group by suppressed;
```

The date bootstrap runs offline on the same columns, never on `raw_payload`.
