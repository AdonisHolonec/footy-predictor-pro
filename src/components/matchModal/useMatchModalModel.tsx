/**
 * useMatchModalModel - the modal's entire derivation layer (state, effects and
 * ~40 derived values), moved verbatim from MatchModal.tsx (Sprint 7, step d).
 * One hook call replaces ~300 inline lines; the render stays in the component.
 */

import { comparePrice } from "../../utils/priceComparison";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "../../context/LocaleContext";
import type { MatchModalProps } from "../MatchModal";
import type { DetailPart } from "./detailParts";
import { deriveDataQuality, deriveSignalEdge } from "../SignalLab";
import type { PredictionRow, XGData } from "../../types";
import { hasRunningScore } from "../../utils/appUtils";
import { listSpecialBetCandidates, pickSpecialBetLegs, specialBetCombinedOdd as specialBetCombinedOddValue, specialBetCombinedOutcome } from "../../utils/specialBet";
import { pickActual } from "../../utils/pickActual";
import { resolveCardMarketOutcome } from "../../utils/cardMarketOutcome";
import { fetchWithAuth } from "../../utils/apiAuth";
import { formatRecommendedPick } from "../../utils/formatRecommendation";
import { deriveRecommendedOdd, isFinalStatus } from "./helpers";

type UseMatchModalModelArgs = {
  match: PredictionRow;
  accessTier: MatchModalProps["accessTier"];
  presentation: MatchModalProps["presentation"];
  hashColor: MatchModalProps["hashColor"];
  logoColors: MatchModalProps["logoColors"];
  openTicket?: MatchModalProps["openTicket"];
};

export function useMatchModalModel(args: UseMatchModalModelArgs) {
  const { match, accessTier, presentation, hashColor, logoColors, openTicket = false } = args;
  const { t: tr } = useLocale();
  const [specialLegCount, setSpecialLegCount] = useState<2 | 3>(openTicket ? 3 : 2);
  // Legacy tab state; MatchModal composes layers with its own part gates (UX-C).
  const [detailTab, setDetailTab] = useState<DetailPart>("live");
  const tab = (ids: DetailPart[]) => (ids.includes(detailTab) ? "" : "hidden");
  /*
   * closeBtnRef survives as the Overlay's initialFocusRef target; modalRef is
   * still the scroll container (momentum-strip scroll-to-top), wired through
   * Overlay's panelRef. Focus trap, focus restore and Escape all moved to the
   * shared Overlay engine (PR 5) — this hook used to carry its own copy-pasted
   * trap/ESC listeners.
   */
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [xgData, setXgData] = useState<XGData | null>(() => {
    if (!match.luckStats) return null;
    return { homeXG: match.luckStats.hXG, awayXG: match.luckStats.aXG };
  });

  const [finalTotals, setFinalTotals] = useState<XGData["marketResults"] | null>(null);
  // Asked again at the final whistle: what was read during the match is not the final count.
  const finished = isFinalStatus(match.status);

  useEffect(() => {
    let cancelled = false;
    fetchWithAuth(`/api/fixtures?view=xg&fixtureId=${match.id}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled || data?.error) return;
        setXgData(data);
        setFinalTotals(finished ? data.marketResults : null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [match.id, finished]);

  const homeColor = logoColors[match.logos?.home || ""] || hashColor(match.teams.home);
  const awayColor = logoColors[match.logos?.away || ""] || hashColor(match.teams.away);
  const pct = (n: number) => Math.round(n || 0);
  // UI exposure only — reads existing valueEngine.markets as-is, does not change
  // candidate generation/ranking (server-utils/value/valueMarkets.js).
  const correctScoreCandidates = (match.valueEngine?.markets || [])
    .filter((m) => m.family === "Correct Score")
    .sort((a, b) => (Number(b.probability) || 0) - (Number(a.probability) || 0));
  const hasFinalScore =
    isFinalStatus(match.status) &&
    match.score?.home !== null &&
    match.score?.away !== null &&
    match.score?.home !== undefined &&
    match.score?.away !== undefined;
  const hasNumericScore = match.score != null && typeof match.score.home === "number" && typeof match.score.away === "number";
  /** Running (non-final) score snapshot — the SCORE question. The LIVE identity
      (label, colour, dot) follows isFixtureInPlay in MatchModal, never this. */
  const hasLiveScore = hasRunningScore(match);
  // Recommended settlement is server-resolved only — never regraded here (see
  // resolveCardMarketOutcome). Renders the persisted verdict, or neutral when still pending.
  const recommendedOutcome = resolveCardMarketOutcome("recommended", match);
  const finalPickResult =
    recommendedOutcome === "win" ? true : recommendedOutcome === "loss" ? false : null;
  const recommendedLabel = formatRecommendedPick(match.recommended, match.teams, tr);
  const recommendedActual = pickActual(match, finalTotals);
  const kickoffDate = new Date(match.kickoff);
  const hasExactConfidence =
    match.recommended?.confidence != null && Number.isFinite(Number(match.recommended?.confidence));
  const confPct = hasExactConfidence ? pct(match.recommended?.confidence) : 0;
  const confidenceCategory = match.recommended?.confidenceCategory || null;
  const effectiveAccessTier = String(accessTier || "free").toLowerCase();
  // By plan, never guessed from the confidence: every plan receives that one.
  const isPremiumLike = effectiveAccessTier === "premium";
  const isFreeLike = effectiveAccessTier === "free";
  const showTierUpgradeLocks = effectiveAccessTier === "free" || effectiveAccessTier === "premium";
  const edgeScore = deriveSignalEdge(match);
  const dq = deriveDataQuality(match);

  /**
   * Decision Layer inputs. They READ already-computed engine output; the price
   * comparison only inverts the displayed probability (utils/priceComparison).
   * It replaced a "Value" figure that carried the value bet's EV — a different
   * bet from the pick it was printed beside.
   */
  const decisionPrice = comparePrice(match);

  /** First plain-language reason from the Explanation engine — never a formula. */
  const pr = match.probs;
  const clamp100 = (n: number) => Math.max(0, Math.min(100, n));
  const ext = {
    pDC1X: pr.pDC1X ?? clamp100(pr.p1 + pr.pX),
    pDC12: pr.pDC12 ?? clamp100(pr.p1 + pr.p2),
    pDCX2: pr.pDCX2 ?? clamp100(pr.pX + pr.p2),
    pU15: pr.pU15 ?? clamp100(100 - pr.pO15),
    pNGG: pr.pNGG ?? clamp100(100 - pr.pGG),
    pU25: pr.pU25 ?? clamp100(100 - pr.pO25)
  };
  const standingsRows = match.leagueStandings;
  const showStandingsBlock =
    Boolean(match.teamContext?.home || match.teamContext?.away || (standingsRows && standingsRows.length > 0));
  const firstHalfPick = match.probs.firstHalf
    ? (() => {
        const pOver = match.probs.firstHalf.pO15;
        if (!Number.isFinite(pOver)) return null;
        return pOver >= 50
          ? {
              // Canonical EN pick for odds matching; display uses localized label below.
              pick: "Over 1.5 FH",
              displayPick: `${tr("match.overLine", { line: "1.5" })}`,
              probability: pOver,
              line: 1.5,
              side: "over" as const
            }
          : {
              pick: "Under 1.5 FH",
              displayPick: `${tr("match.underLine", { line: "1.5" })}`,
              probability: 100 - pOver,
              line: 1.5,
              side: "under" as const
            };
      })()
    : null;
  const htGoalsActual = (() => {
    const fromXg = xgData?.marketResults?.firstHalfGoals;
    if (fromXg != null && Number.isFinite(Number(fromXg))) return Number(fromXg);
    const fromMr = match.marketResults?.firstHalfGoals;
    if (fromMr != null && Number.isFinite(Number(fromMr))) return Number(fromMr);
    const hRaw = match.score?.halftime?.home;
    const aRaw = match.score?.halftime?.away;
    if (hRaw == null || aRaw == null) return null;
    const h = Number(hRaw);
    const a = Number(aRaw);
    if (Number.isFinite(h) && Number.isFinite(a)) return h + a;
    return null;
  })();
  const firstHalfVerdict =
    firstHalfPick && htGoalsActual != null && Number.isFinite(Number(htGoalsActual))
      ? firstHalfPick.side === "over"
        ? Number(htGoalsActual) > firstHalfPick.line
        : Number(htGoalsActual) < firstHalfPick.line
      : null;
  const recommendedOdd = deriveRecommendedOdd(match);
  const specialBetLabels = {
    main: tr("match.featMain"),
    goals: tr("card.marketGoals"),
    corners: tr("match.featCorners"),
    shots: tr("match.featShots"),
    ht: tr("match.featHt"),
    gg: tr("match.marketGgNgg"),
    cards: tr("match.cards"),
    result: tr("match.market1x2")
  };
  const specialBetPool = listSpecialBetCandidates(
    match,
    specialBetLabels,
    match.cardMarketValidations,
    xgData?.marketResults
  );
  const specialBetLegs = pickSpecialBetLegs(specialBetPool, specialLegCount);
  const specialBetCombinedOdd = specialBetCombinedOddValue(specialBetLegs);
  const specialCombinedOutcome = specialBetCombinedOutcome(specialBetLegs);
  // Dependent picks share one place, so three picks may not make a ticket of three.
  const specialBetCandidatesLen = pickSpecialBetLegs(specialBetPool, 3).length;

  const isFocus = presentation === "focus";

  return {
    awayColor, clamp100, closeBtnRef, confPct, confidenceCategory, correctScoreCandidates,
    decisionPrice, detailTab, dq, edgeScore,
    effectiveAccessTier, ext, finalPickResult, firstHalfPick, firstHalfVerdict,
    hasExactConfidence, hasFinalScore, hasLiveScore, hasNumericScore, homeColor, htGoalsActual,
    isFocus, isFreeLike, isPremiumLike, kickoffDate, modalRef, recommendedActual, recommendedLabel,
    recommendedOdd, setDetailTab, setSpecialLegCount, showStandingsBlock, showTierUpgradeLocks,
    specialBetCandidatesLen, specialBetCombinedOdd, specialBetLegs, specialCombinedOutcome,
    specialLegCount, standingsRows, tab, tr, xgData
  };
}