export type TrackRecordSummary = {
  settled: number;
  wins: number;
  losses: number;
  hitRate: number;
  roi: number;
  pnlUnits: number;
  drawdown: number;
  totalStake: number;
  expectedValue: number;
  clv?: number | null;
  clvAvailable?: boolean;
  clvCount?: number;
  clvBeatRate?: number | null;
};

export type TrackRecordTrendPoint = {
  date?: string | null;
  i?: number;
  hitRate?: number | null;
  roi?: number | null;
  settled?: number | null;
  pnlUnits: number;
};

export type RecommendedRecordStats = {
  settled: number;
  wins: number;
  losses: number;
  pushes: number;
  halfWins: number;
  halfLosses: number;
  hitRate: number | null;
  breakEvenRate: number | null;
  promisedRate: number | null;
  roi: number | null;
  roiCi95: number | null;
  pnlUnits: number;
};

/** Recommended picks only, one flat unit each (server-utils/publicRecommendedRecord.js). */
export type RecommendedRecord = RecommendedRecordStats & {
  days: number;
  byFamily: Array<RecommendedRecordStats & { family: string }>;
  gaps: Array<{ from: string; to: string; days: number }>;
  excluded: { invalidMarket: number; implausibleOdds: number };
};

export type PublicTrackRecord = {
  ok: boolean;
  public: boolean;
  source: "snapshots" | "live_settled";
  days: number;
  asOf: string;
  recommended?: RecommendedRecord | null;
  summary: TrackRecordSummary;
  trend: TrackRecordTrendPoint[];
  byMarket?: Array<{ key: string; settled: number; hitRate: number; roi: number }>;
  disclaimer: string;
  error?: string;
};

export async function loadPublicTrackRecord(days: 30 | 45 | 90 = 45): Promise<PublicTrackRecord> {
  const res = await fetch(`/api/backtest?view=public-track&days=${days}`);
  const json = (await res.json()) as PublicTrackRecord;
  if (!res.ok || !json?.ok) {
    throw new Error(json?.error || "Nu am putut încărca track record-ul public.");
  }
  return json;
}

export type LedgerPick = {
  fixtureId: number;
  kickoffAt: string;
  savedAt: string | null;
  league: string | null;
  home: string;
  away: string;
  score: { home: number; away: number } | null;
  pick: string;
  family: string | null;
  period: string | null;
  scope: string | null;
  bookLine: number | null;
  odd: number | null;
  confidence: number | null;
  outcome: "win" | "loss" | "push" | "half_win" | "half_loss";
  profit: number | null;
  excluded: "invalidMarket" | "implausibleOdds" | null;
};

export type PickLedger = { total: number; page: number; pages: number; items: LedgerPick[] };

/** Settled recommended picks behind the public totals, newest first. */
export async function loadPickLedger(days: 30 | 45 | 90, page: number): Promise<PickLedger> {
  const res = await fetch(`/api/backtest?view=public-track&days=${days}&picks=1&page=${page}`);
  const json = (await res.json()) as PickLedger & { ok?: boolean; error?: string };
  if (!res.ok || !json?.ok) throw new Error(json?.error || "ledger_failed");
  return json;
}
