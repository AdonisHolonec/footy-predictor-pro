# SHOTS-001: total-shots estimate

**Status:** ready, not in production. Do not merge before CH-012 and CH-014 have closed for Shots:
both evaluate Shots recommendations, and this changes the probability behind them.

## What was wrong

- The estimate started from 23 shots per match (or on-target shots × 2.3). Our own provider
  averages, for teams with 5+ matches, are 27–31 depending on the competition.
- A ceiling of 14 per team, meant for corners, hid the result of that low start: 1,157 of 1,281
  team-based estimates had at least one team at the ceiling.
- Lifting the ceiling alone makes it worse (below).

## Evidence

17,894 public matches, 7 leagues, 2019-07 to 2026-09, each predicted only from earlier matches
(last 10 per team, league average of the previous 300). Lines 18.5, 20.5, 22.5, 24.5.

| variant | bias | mean error | Brier |
|---|---|---|---|
| today | −0.73 | 4.71 | 0.2003 |
| ceiling lifted only | +1.87 | 5.24 | 0.2029 |
| league average only | −0.06 | 4.57 | 0.1914 |
| right average, full team effect | −0.07 | 4.70 | 0.1968 |
| **right average, half team effect** | −0.07 | **4.46** | **0.1857** |

The weight barely matters between 0.3 and 0.6. On matches from 2023-07 on (7,773), 0.5 gives
Brier 0.1755 against 0.1887 today; the best weight there, 0.4, gives 0.1752.

**Limit:** the public source counts about 25 shots per match against about 28 at our provider, so
the size of the gain on our own matches is not proven. Our own settled totals are too few (24).

## Change

- `deriveMarketLambdas`: for `shots_total` only, half the team effect and a ceiling of 30.
- `shotsAvgTotal` per league, from provider averages read on 2026-12-27. Europa League uses the default 28.
- Corners, shots on target, cards and goals are untouched.
