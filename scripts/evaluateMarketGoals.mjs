#!/usr/bin/env node
/**
 * CH-016 evaluation — READ-ONLY.
 *
 *   node scripts/evaluateMarketGoals.mjs                  (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
 *   node scripts/evaluateMarketGoals.mjs --input rows.json (rows exported with SELECT below)
 *
 * Before the first look it prints sample counts and nothing about outcomes.
 * Rules: docs/audits/CH-016-market-implied-goals-preregistration.md
 */

import fs from "node:fs";
import process from "node:process";
import { MARKETS, POPULATION_START, evaluate } from "../server-utils/validation/marketImpliedGoals.js";

// Narrow JSON paths, never raw_payload itself: one document is >100 KB.
const SELECT = [
  "fixture_id",
  "kickoff_at",
  "saved_at",
  "match_status",
  "score_home",
  "score_away",
  "odds_home",
  "odds_draw",
  "odds_away",
  "probs:raw_payload->probs",
  "goals25:raw_payload->marketOdds->goals25"
].join(",");
const PAGE = 200;

async function fetchRows(url, key) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE) {
    const qs = new URLSearchParams({
      select: SELECT,
      saved_at: `gte.${POPULATION_START}`,
      match_status: "eq.FT",
      order: "kickoff_at.asc,fixture_id.asc",
      limit: String(PAGE),
      offset: String(offset)
    });
    const res = await fetch(`${url}/rest/v1/predictions_history?${qs}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    if (!res.ok) throw new Error(`PostgREST ${res.status} while reading predictions_history`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

function print(report) {
  console.log(`${report.experiment} — ${report.status}`);
  console.log(`usable fixtures: ${report.usable}`);
  for (const [reason, n] of Object.entries(report.excluded)) console.log(`  excluded ${reason}: ${n}`);
  if (!report.look) {
    console.log(`Outcomes stay hidden until ${report.nextLook} usable fixtures.`);
    return;
  }
  console.log(`Brier difference, implied − served, first ${report.look} fixtures (negative = implied is better)`);
  for (const [name, r] of [["ALL", report.all], ...MARKETS.map((m) => [m, report.markets[m]])]) {
    console.log(`  ${name.padEnd(4)} ${r.mean.toFixed(5)}  95% [${r.lo.toFixed(5)}, ${r.hi.toFixed(5)}]  ${r.days} dates`);
  }
}

async function main() {
  const at = process.argv.indexOf("--input");
  if (at !== -1) return print(evaluate(JSON.parse(fs.readFileSync(process.argv[at + 1], "utf8"))));
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!url || !key) throw new Error("set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or pass --input rows.json");
  return print(evaluate(await fetchRows(url, key)));
}

main().catch((err) => {
  console.error(`evaluateMarketGoals failed: ${err.message}`);
  process.exitCode = 1;
});
