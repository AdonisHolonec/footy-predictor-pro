/**
 * Stage10Persistence — history + FI persist (moved from api/predict.js).
 */

import { assertSupabaseConfigured, getSupabaseAdmin } from "../../supabaseAdmin.js";
import { applyCanonicalPayloads, upsertPredictionsHistory } from "../../predictionsHistory.js";
import { persistFeatureImportanceRows } from "../../importance/persistFeatureImportance.js";
import { persistContextSnapshots } from "../../context/persistContextSnapshots.js";
import { linkUserPredictionFixtures } from "../../linkUserPredictionFixtures.js";

export const STAGE_ID = "Stage10Persistence";
export const STAGE_DESCRIPTION = "History and feature-importance persistence.";

/**
 * @param {object} context
 */
export async function run(context) {
  if (context.halted) return context;

  const { req, res } = context;
  const out = context.out || [];
  const usageCtx = context.usageCtx;

  const persistable = out.filter((row) => !row.insufficientData);
  context.persistable = persistable;

  const supabaseConfig = assertSupabaseConfigured();
  if (!supabaseConfig.ok) {
    context.skipPersist = true;
    if (!context.stageMarks) context.stageMarks = {};
    context.stageMarks[STAGE_ID] = { status: "skipped_no_supabase", at: Date.now() };
    return context;
  }

  if (persistable.length > 0) {
    try {
      const persistStats = await upsertPredictionsHistory(persistable);
      try {
        await persistFeatureImportanceRows(persistable);
      } catch (fiErr) {
        console.error("[predict featureImportance]", fiErr?.message || fiErr);
      }
      try {
        await persistContextSnapshots(context.contextSnapshots);
      } catch (ctxErr) {
        console.error("[predict contextSnapshot]", ctxErr?.message || ctxErr);
      }
      if (usageCtx?.userId) {
        const supabase = getSupabaseAdmin();
        const link = await linkUserPredictionFixtures(
          usageCtx.userId,
          persistable.map((p) => p.id)
        );
        if (!link.ok) {
          res.setHeader("X-Persist-Warning", "user_prediction_fixtures_link_failed");
        }
        try {
          const persistInserted = Number(persistStats?.inserted ?? 0);
          const persistUpdated = Number(persistStats?.updated ?? 0);
          const persistSkippedFinal = Number(persistStats?.skippedFinal ?? 0);
          const persistSkippedStale = Number(persistStats?.skippedStale ?? 0);
          const persistSkippedPrekickoff = Number(persistStats?.skipped ?? 0);
          await supabase.from("history_sync_log").insert({
            source: "predict_persist",
            method: String(req.method || "GET").toUpperCase(),
            ok: true,
            scanned: Number(persistStats?.count ?? persistable.length ?? 0),
            updated: persistInserted + persistUpdated,
            persist_inserted: persistInserted,
            persist_updated: persistUpdated,
            persist_skipped_final: persistSkippedFinal,
            persist_skipped_stale: persistSkippedStale,
            persist_skipped_prekickoff: persistSkippedPrekickoff
          });
        } catch {
          // telemetry must never block predict response
        }
      }
    } catch (persistError) {
      console.error("[predict persist]", persistError?.message || persistError);
      res.setHeader("X-Persist-Warning", "predictions_history_upsert_failed");
    }
  }

  // ONE SOURCE OF TRUTH for already-started fixtures. Nothing here re-predicts
  // anything: the stage swaps the freshly computed row for the prediction of
  // record that was frozen at kickoff, keeping only the live result fields from
  // the fresh one. Every surface — admin, mobile, history — then renders the
  // same prediction instead of whichever run it happened to be holding.
  context.out = await applyCanonicalPayloads(out);

  if (!context.stageMarks) context.stageMarks = {};
  context.stageMarks[STAGE_ID] = { status: "ok", at: Date.now() };
  return context;
}

export default { STAGE_ID, STAGE_DESCRIPTION, run };
