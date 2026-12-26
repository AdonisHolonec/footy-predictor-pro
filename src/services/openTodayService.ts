/** Ties today's already calculated matches to the account; returns the ids that were added. Costs nothing, see server-utils/openToday.js. */
export async function openToday(accessToken: string, leagueIds: number[]): Promise<number[]> {
  const response = await fetch(`/api/history?view=open-today&leagueIds=${leagueIds.join(",")}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const json = (await response.json()) as { ok?: boolean; added?: number[] };
  return response.ok && json.ok && Array.isArray(json.added) ? json.added : [];
}
