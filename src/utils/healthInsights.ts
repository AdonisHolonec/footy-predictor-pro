/**
 * Health insights (S4).
 *
 * Turns the observability bundle into sentences an operator can act on. The dashboard
 * already renders a dozen raw figures; a number without a reading is a question, not an
 * answer, so every insight here leads with what the figure MEANS and keeps the digits as
 * supporting evidence.
 *
 * Pure and side-effect free on purpose: the judgement calls — what counts as a healthy
 * edge, when a backlog stops being normal — are the part worth testing, and they should
 * not be buried in JSX.
 *
 * Reads only. Nothing here feeds back into predictions, recommendations or settlement.
 */

import { counted, days } from "../components/admin/app/adminView";
import type { AlertThresholds, HealthDashboardBundle } from "../types";

export type InsightTone = "good" | "watch" | "bad" | "unknown";

export type InsightFigure = {
  label: string;
  value: string;
};

export type HealthInsight = {
  id: string;
  title: string;
  /** The single number worth leading with, already formatted. */
  headline: string;
  /** One sentence: what this means. Never a restatement of the headline. */
  verdict: string;
  tone: InsightTone;
  /**
   * Overrides the tone's default wording. "No data" and "nothing has happened yet" are both
   * unjudgeable, but they are not the same claim, and a card carrying real figures must not
   * label itself empty.
   */
  statusLabel?: string;
  figures: InsightFigure[];
};

/**
 * A recommended pick priced against a book carrying its margin should land slightly
 * negative. Far below means we recommend picks whose odds, by our own chances, do not pay;
 * far above means the claimed edge is too good to be true and usually points at stale odds.
 */
const EDGE_HEALTHY_MIN_PCT = -6;
const EDGE_HEALTHY_MAX_PCT = 3;
const EDGE_SUSPICIOUS_PCT = 10;

/** Above this share, grading falls back to line heuristics often enough to matter. */
const UNKNOWN_FAMILY_WATCH_PCT = 25;

/**
 * Used only until the server's own figures arrive. The authority is `bundle.thresholds`,
 * derived from the alert rule table and already carrying any env override — a card that
 * disagreed with the alert fired on the same number would be worse than no card.
 */
type ResolvedThresholds = { [K in keyof AlertThresholds]: number };

const DEFAULT_THRESHOLDS: ResolvedThresholds = {
  settlementPendingWarn: 5,
  settlementPendingCritical: 20,
  settlementStaleMinutes: 1440,
  snapshotStaleMinutes: 2880,
  benchmarkBacklogWatch: 200,
  predictionFailuresWatch: 3
};

/** The jobs in words, and whether anything a user sees depends on them. */
const JOBS: Record<string, { name: string; study?: boolean }> = {
  historySync: { name: "verificarea rezultatelor" },
  metaLearningRefresh: { name: "datele de studiu ale modelului", study: true }
};
const jobNames = (ids: string[]) => ids.map((id) => JOBS[id]?.name ?? id).join(", ");
const onlyStudy = (ids: string[]) => ids.every((id) => JOBS[id]?.study);
/** Study data is read by no prediction, result or card. */
const consequence = (ids: string[]) =>
  onlyStudy(ids) ? "Pronosticurile și rezultatele nu sunt afectate." : "Până se rezolvă, celelalte cifre pot fi vechi.";

function num(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** A published threshold that is missing or unusable falls back rather than poisoning a comparison. */
function thresholdsOf(bundle: HealthDashboardBundle): ResolvedThresholds {
  const published = bundle.thresholds;
  if (!published) return DEFAULT_THRESHOLDS;

  const resolved = { ...DEFAULT_THRESHOLDS };
  for (const key of Object.keys(DEFAULT_THRESHOLDS) as Array<keyof AlertThresholds>) {
    const value = num(published[key]);
    if (value != null) resolved[key] = value;
  }
  return resolved;
}

function fmtPct(value: number | null | undefined, digits = 1): string {
  const n = num(value);
  return n == null ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

function fmtPlainPct(value: number | null | undefined, digits = 1): string {
  const n = num(value);
  return n == null ? "—" : `${n.toFixed(digits)}%`;
}

function fmtCount(value: number | null | undefined): string {
  const n = num(value);
  return n == null ? "—" : String(Math.round(n));
}

function fmtMs(value: number | null | undefined): string {
  const n = num(value);
  if (n == null) return "—";
  return n >= 1000 ? `${(n / 1000).toFixed(1)}s` : `${Math.round(n)}ms`;
}

/** Ages are read at a glance, so they degrade to the coarsest useful unit. */
export function fmtAge(minutes: number | null | undefined): string {
  const n = num(minutes);
  if (n == null) return "niciodată";
  if (n < 60) return `acum ${Math.round(n)} min`;
  if (n < 2880) return `acum ${Math.round(n / 60)} h`;
  return `acum ${days(Math.round(n / 1440))}`;
}

const UNKNOWN: Pick<HealthInsight, "headline" | "verdict" | "tone" | "figures"> = {
  headline: "—",
  verdict: "Încă nu sunt date. Apar după primul raport zilnic.",
  tone: "unknown",
  figures: []
};

/**
 * Model edge. Reads `recommendedEv`, which grades the pick we actually surface — NOT
 * `valueMarketEv`, which grades the best-value market and is a different bet entirely.
 */
export function buildEdgeInsight(bundle: HealthDashboardBundle): HealthInsight {
  const base = { id: "model_edge", title: "Avantajul față de cote" };
  const prediction = bundle.snapshot?.prediction;
  const ev = prediction?.recommendedEv;
  const median = num(ev?.median);

  if (!ev || median == null) return { ...base, ...UNKNOWN };

  const p25 = num(ev.p25);
  const p75 = num(ev.p75);
  const figures: InsightFigure[] = [
    {
      label: "De obicei între",
      value: p25 != null && p75 != null ? `${fmtPct(p25)} și ${fmtPct(p75)}` : "—"
    },
    { label: "Sub zero", value: fmtPlainPct(ev.negativePct, 0) },
    { label: "Încredere medie", value: fmtPlainPct(prediction?.avgConfidence, 0) },
    { label: "Cotă medie", value: num(prediction?.avgOdds)?.toFixed(2) ?? "—" },
    { label: "Pronosticuri măsurate", value: fmtCount(ev.n) }
  ];

  if (median >= EDGE_HEALTHY_MIN_PCT && median <= EDGE_HEALTHY_MAX_PCT) {
    return {
      ...base,
      headline: fmtPct(median, 2),
      tone: "good",
      verdict:
        "Pronosticurile sunt aproape de cotele pieței, puțin sub marja casei. Așa arată un model bine reglat, nu e nimic de reparat.",
      figures
    };
  }

  if (median < EDGE_HEALTHY_MIN_PCT) {
    return {
      ...base,
      headline: fmtPct(median, 2),
      tone: median < EDGE_HEALTHY_MIN_PCT * 2 ? "bad" : "watch",
      verdict:
        "Am recomandat prea des variante cu o cotă prea mică față de șansa lor.",
      figures
    };
  }

  return {
    ...base,
    headline: fmtPct(median, 2),
    tone: median >= EDGE_SUSPICIOUS_PCT ? "bad" : "watch",
    verdict:
      "Avantajul pare prea mare ca să fie real. Verifică întâi dacă nu cumva cotele sunt vechi.",
    figures
  };
}

/**
 * Settlement. The number that matters is not "how many rows" but "how many finished
 * fixtures the user still sees as Pending", which is what an ungraded recommended pick
 * looks like on a card.
 */
export function buildSettlementInsight(bundle: HealthDashboardBundle): HealthInsight {
  const base = { id: "settlement", title: "Verificarea rezultatelor" };
  const health = bundle.settlementHealth;
  if (!health?.ok) return { ...base, ...UNKNOWN };

  const thresholds = thresholdsOf(bundle);
  const pending = num(health.recommendedStillPending) ?? 0;
  const age = num(health.ageMinutes);
  const unknownFamilyPct = num(bundle.snapshot?.prediction?.unknownFamilyPct);

  const figures: InsightFigure[] = [
    { label: "Ultima rulare", value: fmtAge(age) },
    { label: "Meciuri terminate", value: fmtCount(health.totals?.finishedScanned) },
    { label: "Verificate", value: fmtCount(health.totals?.recommendedSettled) },
    { label: "Amânate pentru consum", value: fmtCount(health.totals?.skippedByBudget) },
    { label: "Fără tip de pronostic", value: fmtPlainPct(unknownFamilyPct, 0) }
  ];

  if (age != null && age >= thresholds.settlementStaleMinutes) {
    return {
      ...base,
      headline: fmtAge(age),
      tone: "bad",
      verdict:
        "Verificarea rezultatelor s-a oprit. Toate cifrele de aici sunt cel puțin la fel de vechi.",
      figures
    };
  }

  if (pending === 0) {
    return {
      ...base,
      headline: "0",
      tone: "good",
      verdict: "Toate meciurile terminate au rezultatul verificat. Nimic nu a rămas în așteptare.",
      figures
    };
  }

  const overWatch = unknownFamilyPct != null && unknownFamilyPct >= UNKNOWN_FAMILY_WATCH_PCT;
  return {
    ...base,
    headline: fmtCount(pending),
    tone:
      pending >= thresholds.settlementPendingCritical
        ? "bad"
        : pending >= thresholds.settlementPendingWarn
          ? "watch"
          : "good",
    verdict:
      pending < thresholds.settlementPendingWarn
        ? `${counted(pending, "Un meci terminat așteaptă", "meciuri terminate așteaptă")} încă rezultatul. De obicei sursa de date nu are statisticile, nu este o greșeală a noastră.`
        : overWatch
          ? `${counted(pending, "Un meci terminat nu are", "meciuri terminate nu au")} rezultat, iar multe pronosticuri nu au tipul salvat, deci verificarea se face aproximativ.`
          : `${counted(pending, "Un meci terminat nu are", "meciuri terminate nu au")} încă rezultat. Utilizatorii le văd „în așteptare”.`,
    figures
  };
}

/**
 * Delivery. A persist failure is the serious entry here: the user was shown a prediction
 * that never reached the database, so it vanishes when they reconnect.
 */
export function buildDeliveryInsight(bundle: HealthDashboardBundle): HealthInsight {
  const base = { id: "delivery", title: "Livrarea pronosticurilor" };
  const health = bundle.predictionHealth;
  if (!health) return { ...base, ...UNKNOWN };

  const thresholds = thresholdsOf(bundle);
  const generated = num(health.generatedToday) ?? 0;
  const persistFailures =
    (num(health.persistFailures?.history) ?? 0) + (num(health.persistFailures?.ownership) ?? 0);
  const failures = num(health.failures) ?? 0;

  const servedFromCache = num(health.servedFromCache) ?? 0;
  const figures: InsightFigure[] = [
    { label: "Calculate / din memorie", value: `${fmtCount(health.servedLive)} / ${fmtCount(health.servedFromCache)}` },
    { label: "Din memorie", value: fmtPlainPct(health.cacheServedPct, 0) },
    { label: "Timp de calcul", value: fmtMs(health.p95GenerationMs) },
    // The channel reports an average of 0 when it has no samples. Rendering that as "0ms"
    // would claim a measurement nobody took.
    { label: "Răspuns din memorie", value: servedFromCache > 0 ? fmtMs(health.avgCachedLatencyMs) : "—" },
    { label: "Surse de rezervă folosite", value: fmtCount(health.upstreamFallbacks) }
  ];

  if (persistFailures > 0) {
    return {
      ...base,
      headline: fmtCount(persistFailures),
      tone: "bad",
      verdict:
        "Unele pronosticuri au fost afișate, dar nu s-au salvat. Dispar când utilizatorul intră din nou. Asta e mai important decât orice viteză de pe pagină.",
      figures
    };
  }

  if (failures >= thresholds.predictionFailuresWatch) {
    return {
      ...base,
      headline: fmtCount(failures),
      // The rule table's own escalation for this counter is a little over 3x the warn band.
      tone: failures >= thresholds.predictionFailuresWatch * 3 ? "bad" : "watch",
      verdict: "Cererile de pronosticuri dau eroare azi. Utilizatorii văd erori, nu doar așteaptă.",
      figures
    };
  }

  if (generated === 0) {
    return {
      ...base,
      headline: "0",
      tone: "unknown",
      // Not "No data": the counters reported, they reported nothing happening.
      statusLabel: "Nimic încă",
      verdict: "Azi nu s-a cerut încă niciun pronostic, deci timpii de mai jos nu spun nimic.",
      figures
    };
  }

  return {
    ...base,
    headline: fmtCount(generated),
    tone: "good",
    verdict: `${counted(generated, "Un pronostic livrat", "pronosticuri livrate")} azi, toate salvate. ${fmtPlainPct(health.cacheServedPct, 0)} au venit din memorie, fără așteptare.`,
    figures
  };
}

/**
 * Freshness. Answers the question every other card depends on: can these numbers still be
 * trusted? A stopped cron is worse than a bad reading, because a bad reading is at least
 * current.
 */
export function buildFreshnessInsight(bundle: HealthDashboardBundle): HealthInsight {
  const base = { id: "freshness", title: "Cât de noi sunt datele" };
  const thresholds = thresholdsOf(bundle);
  const snapshot = bundle.snapshot;
  const benchmark = bundle.benchmarkHealth;
  const snapshotAge = num(snapshot?.ageMinutes);

  const failingJobs = snapshot?.cron?.failingJobs || [];
  const staleJobs = snapshot?.cron?.staleJobs || [];

  const figures: InsightFigure[] = [
    { label: "Perioada raportului", value: snapshot?.windowDays ? days(snapshot.windowDays) : "—" },
    { label: "Comparate cu alte surse", value: fmtPlainPct(benchmark?.coveragePct, 0) },
    { label: "De comparat", value: fmtCount(benchmark?.backlog) },
    { label: "Ultima comparație", value: fmtAge(benchmark?.ageMinutes) }
  ];

  if (!snapshot) {
    return {
      ...base,
      headline: "—",
      tone: "unknown",
      verdict: "Nu există încă un raport zilnic. Unele carduri rămân goale până la prima rulare.",
      figures
    };
  }

  if (failingJobs.length > 0) {
    return {
      ...base,
      headline: fmtAge(snapshotAge),
      tone: onlyStudy(failingJobs) ? "watch" : "bad",
      verdict: `Ultima rulare a dat eroare: ${jobNames(failingJobs)}. ${consequence(failingJobs)}`,
      figures
    };
  }

  if (staleJobs.length > 0) {
    return {
      ...base,
      headline: fmtAge(snapshotAge),
      tone: onlyStudy(staleJobs) ? "watch" : "bad",
      verdict: `Fără nicio rulare de peste o zi: ${jobNames(staleJobs)}. ${consequence(staleJobs)}`,
      figures
    };
  }

  if (snapshotAge != null && snapshotAge >= thresholds.snapshotStaleMinutes) {
    return {
      ...base,
      headline: fmtAge(snapshotAge),
      tone: "watch",
      verdict: "Raportul este vechi. Cifrele despre avantaj și rezultate pot să nu mai fie de azi.",
      figures
    };
  }

  const backlog = num(benchmark?.backlog) ?? 0;
  if (backlog >= thresholds.benchmarkBacklogWatch) {
    return {
      ...base,
      headline: fmtAge(snapshotAge),
      tone: "watch",
      verdict: `Raportul este la zi, dar ${counted(backlog, "un meci așteaptă", "meciuri așteaptă")} comparația cu alte surse. Este limitată de consumul API, nu stricată.`,
      figures
    };
  }

  return {
    ...base,
    headline: fmtAge(snapshotAge),
    tone: "good",
    verdict: "Toate sarcinile automate au rulat cu bine, deci cifrele de pe pagină sunt la zi.",
    figures
  };
}

/** Ordered worst-first so the card that needs attention is the one read first. */
const TONE_RANK: Record<InsightTone, number> = { bad: 0, watch: 1, unknown: 2, good: 3 };

export function buildHealthInsights(bundle: HealthDashboardBundle | null | undefined): HealthInsight[] {
  if (!bundle) return [];
  return [
    buildEdgeInsight(bundle),
    buildSettlementInsight(bundle),
    buildDeliveryInsight(bundle),
    buildFreshnessInsight(bundle)
  ].sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone]);
}
