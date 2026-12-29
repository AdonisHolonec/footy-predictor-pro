/** Ties the already calculated matches of a day (0 = today) to the account; returns the ids that were added. Costs nothing, see server-utils/openToday.js. */
export async function openToday(accessToken: string, leagueIds: number[], day: number): Promise<number[]> {
  const response = await fetch(`/api/history?view=open-today&day=${day}&leagueIds=${leagueIds.join(",")}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const json = (await response.json()) as { ok?: boolean; added?: number[] };
  return response.ok && json.ok && Array.isArray(json.added) ? json.added : [];
}
