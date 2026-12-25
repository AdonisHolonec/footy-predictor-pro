/**
 * One PredictorV3 run with inputs supplied by the caller, returned and never
 * persisted. Same assets and same fixture stages as /api/predict; Stage10–12
 * (persistence, masking, response) are simply not run.
 */

import { createPipelineContext } from "../pipeline/PipelineContext.js";
import { inferSeason } from "../pipeline/predictHelpers.js";
import { runFixtureStageLoop } from "../pipeline/stages/runFixtureStageLoop.js";
import { loadModelAssets } from "../pipeline/stages/Stage01DataCollection.js";

/** @returns {(input: { fixture: object, odds: object, lineups: object[], injuries?: object[] }) => Promise<object|null>} */
export async function createShadowPredictor() {
  const assets = await loadModelAssets(createPipelineContext(null, null));

  return async function predictOne({ fixture, odds, lineups, injuries }) {
    const fixtureId = Number(fixture.fixture.id);
    const date = String(fixture.fixture.date).slice(0, 10);
    const context = {
      ...assets,
      out: [],
      contextSnapshots: [],
      date,
      season: inferSeason(date),
      leagueIds: [String(fixture.league.id)],
      effectiveLimit: 1,
      allFixtures: [fixture],
      oddsByFixtureId: Object.assign(new Map([[fixtureId, odds]]), { perFixture: true }),
      suppliedInputsByFixtureId: new Map([[fixtureId, { lineups, injuries }]])
    };
    await runFixtureStageLoop(context);
    const row = context.out[0];
    return row && !row.insufficientData ? row : null;
  };
}
