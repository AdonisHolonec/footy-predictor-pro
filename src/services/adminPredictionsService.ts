import { fetchWithAuth } from "../utils/apiAuth";

/** Matches with predictions ready, per day: today first, then the next two. */
export type PredictionsReady = {
  leagues: number;
  days: { date: string; matches: number }[];
  lastRunAt: string | null;
};

export type GeneratedDay = { matches: number; /** The daily API budget is too low for this day. */ skipped: boolean };

async function readOk(res: Response) {
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.ok !== true) throw new Error(`HTTP ${res.status}`);
  return body;
}

export async function fetchPredictionsReady(): Promise<PredictionsReady> {
  return readOk(await fetchWithAuth("/api/admin?view=predictions"));
}

/** Runs the morning run for one day (0 = today), every supported league. Takes up to a few minutes. */
export async function generateDay(day: number): Promise<GeneratedDay> {
  const body = await readOk(await fetchWithAuth(`/api/cron/warm-predict?run=morning&day=${day}`, { method: "POST" }));
  return { matches: body.predict?.summary?.count ?? 0, skipped: body.skipped === true };
}
