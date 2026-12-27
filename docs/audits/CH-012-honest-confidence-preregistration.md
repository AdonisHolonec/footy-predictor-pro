# CH-012 — Honest confidence for side families (pre-registration)

> **VOID for Corners, Shots and Shots on Target, 2026-12-27.** The probabilities behind them were corrected before the
> first look, by decision of the product owner. See SIDE-001-corners-and-shots-estimates.md.

**Status:** PRE-REGISTERED, not yet evaluated. Registered 2026-12-20.
**Production changes in this document:** none. It fixes the question, the
data, the arms and the decision rule *before* the evaluation data exists.
Changing any number below after the first evaluation row is saved voids the
test.

## 1. Question

The Recommended pick shows a confidence (`recommended_confidence`) that, for
two families, promises far more than it wins:

| family (settled, kickoff 2026-09-11 → 2026-10-19) | n | stated | won |
|---|---|---|---|
| Corners | 304 | 76.52% | 67.76% |
| Shots | 201 | 82.21% | 62.69% |

Earlier audits (`corners-deep-dive`, CH-007, CH-011) showed the Corners
probability carries no fixture-level signal: the 85%+ band wins *less* than
the rest. No model repair is attempted here. The question is only:

> Is the displayed confidence more honest (lower Brier) if, for a given family,
> it is replaced by that family's historical hit rate, or shrunk towards it?

## 2. Frozen reference rates (training window)

Computed once on 2026-12-20 from `predictions_history`, kickoff
`[2026-09-11, 2026-10-20)`, `validation in ('win','loss')`,
`recommended_market_valid is not false`. **These numbers are frozen.**

| family | n | wins | frozen rate `R` |
|---|---|---|---|
| Corners | 304 | 206 | **0.6776** |
| Shots | 201 | 126 | **0.6269** |
| Shots on Target (secondary) | 144 | 115 | 0.7986 |
| Over/Under (secondary) | 193 | 138 | 0.7150 |

Rows with kickoff 2026-12-16 → 2026-12-20 were already inspected while
designing this test. They belong to **neither** window.

## 3. Evaluation population

Every Recommended row with:

- `saved_at >= 2026-12-21T00:00:00Z` (saved after registration)
- `validation in ('win','loss')` (pushes and voids excluded)
- `recommended_market_valid is not false`
- `recommended_family` = `Corners` or `Shots` (primary), or `Shots on Target` / `Over/Under` (secondary, reported only)

Outcome `y = 1` for win, `0` for loss. The stated probability is
`p = recommended_confidence / 100`.

## 4. Arms (per family)

| arm | displayed probability |
|---|---|
| A0 (control) | `p` (today's behaviour) |
| A1 | `R` (frozen family rate, constant) |
| A2 | `0.5·p + 0.5·R` (shrink) |

No other arm may be added after registration.

## 5. Metrics

- **Primary:** paired per-row Brier difference `d = (arm − y)² − (p − y)²`.
  Mean and 95% CI by normal approximation on the per-row `d`.
- **Robustness (must agree in sign):** the same CI by bootstrap resampling
  whole kickoff *dates* (2,000 resamples). Rows on the same day are correlated.
- **Ranking check:** AUC of `p` within the family, with a 95% CI (DeLong or
  bootstrap). A1 is constant, so it gives up any ranking `p` has.
- **Secondary, reported only:** ECE over 10 equal-width bins; mean stated vs
  observed.

## 6. Sample size and looks

- Corners: first look at **n ≥ 300** evaluation rows.
- Shots: first look at **n ≥ 150**.
- At most **one** extension per family, to double its n (600 / 300), and only
  when the first look is HOLD. No other interim looks.
- If Shots stays below 150 rows for 60 days after registration (the family
  shrank sharply in December), it is reported as NOT EVALUABLE. Its threshold
  is not lowered.

The training-window sd of `d` for Corners A1 was about 0.11. At n = 300 the CI
half-width is about ±0.013, against an observed effect near −0.017. One
extension is therefore planned for, not assumed away.

## 7. Decision rule (per family, applied at each permitted look)

1. **ADOPT A1** if the A1 − A0 mean `d` is < 0 with its 95% CI excluding 0,
   the date-bootstrap CI agrees in sign, **and** the AUC CI of `p` includes 0.5
   (no ranking is being thrown away).
2. **ADOPT A2** if the AUC CI of `p` *excludes* 0.5 (ranking exists) and the
   A2 − A0 mean `d` is < 0 with its CI excluding 0 and the bootstrap agreeing.
3. **REJECT** if the chosen arm's mean `d` ≥ 0 at any permitted look.
4. Otherwise **HOLD**. HOLD at the first look triggers the single extension.
   HOLD at the extension becomes **REJECT**.

Families are judged independently. No pooling across families.

## 8. What adoption would and would not change

- **Would change:** only the confidence *displayed* for the adopted family,
  plus its persisted value going forward.
- **Would not change:** which pick is Recommended. Selection compares
  probabilities across families, so a constant per-family value would
  reshuffle picks. Any selection change is a separate, separately registered
  decision.
- Adoption ships behind a single switch that can be rolled back, the same way
  `MODEL_MARKET_BLEND_WEIGHT=profile` rolls back the blend weight (PR #305).

## 9. Reference query (evaluation)

```sql
with frozen(fam, r) as (values ('Corners', 0.6776), ('Shots', 0.6269),
                               ('Shots on Target', 0.7986), ('Over/Under', 0.7150)),
ev as (
  select h.recommended_family fam, h.kickoff_at::date d,
         h.recommended_confidence / 100.0 p, (h.validation = 'win')::int y, f.r
  from predictions_history h join frozen f on f.fam = h.recommended_family
  where h.saved_at >= '2026-12-21T00:00:00Z'
    and h.validation in ('win', 'loss')
    and h.recommended_market_valid is not false)
select fam, count(*) n,
       avg((r - y)^2 - (p - y)^2) d_a1,
       stddev((r - y)^2 - (p - y)^2) / sqrt(count(*)) se_a1,
       avg(((0.5*p + 0.5*r) - y)^2 - (p - y)^2) d_a2,
       stddev(((0.5*p + 0.5*r) - y)^2 - (p - y)^2) / sqrt(count(*)) se_a2
from ev group by fam;
```

The AUC and the date bootstrap run offline on the same rows, using columns
only, never `raw_payload`.
