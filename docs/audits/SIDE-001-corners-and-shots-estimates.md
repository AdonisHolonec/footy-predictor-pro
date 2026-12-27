# SIDE-001: corners and shots estimates

**Decision taken 2026-12-27 by the product owner:** correct the estimates now. Corners, Shots and
Shots on Target leave CH-012 and CH-014 as **VOID**; neither test is evaluated on them.

## What was wrong

- The two teams' last-10 averages were multiplied and used whole. Ten matches are too few for that,
  so the estimates were far too extreme.
- League averages were out of date (Premier League corners 10.7, against 10.0 this season).
- Total shots also stopped at 14 per team, a ceiling meant for corners. 1,157 of 1,281 team-based
  estimates touched it. Lifting it alone makes the estimate worse.

## Evidence

Public matches, 2019-07 to 2026-09, each predicted only from earlier matches (last 10 per team, league
average of the previous 300). "Said / happened": average chance stated at 70% or more, and how often it came true.

| market | matches | variant | mean error | Brier | said / happened |
|---|---|---|---|---|---|
| corners | 13,639 | before | 2.90 | 0.247 | 82% / 66–67% |
| corners | | league average only | 2.70 | 0.223 | 75% / 73% |
| corners | | **a quarter of the team effect** | **2.69** | **0.222** | 76% / 74% |
| shots on target | 17,889 | before | 2.69 | 0.228 | 84% / 72% |
| shots on target | | **a quarter of the team effect** | **2.46** | **0.211** | 78% / 78% |
| total shots | 17,894 | before | 4.71 | 0.200 | |
| total shots | | ceiling lifted only | 5.24 | 0.203 | |
| total shots | | **half the team effect** | **4.46** | **0.186** | |

Both periods, before and after 2023-07, agree for corners and total shots; shots on target were checked
on the whole period only. Separate home and away averages (last 5 or last 10) did not improve corners.

**Limits.** The public source counts shots differently from our provider (about 25 per match against 28).
Nothing here shows that these markets are profitable against real odds.

## Change

- `deriveMarketLambdas`: a quarter of the team effect for corners and shots on target, half for total shots.
- Corners, shots-on-target and total-shots averages per league, from our provider's figures on 2026-12-27.
- Goals, 1X2, double chance and cards are untouched.
