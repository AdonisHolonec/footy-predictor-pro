/** How many days a plan opens, today included: Free today, Premium tomorrow too, Ultra the day after as well. */
export function forecastWindowDays(tier) {
  if (tier === "ultra") return 3;
  if (tier === "premium") return 2;
  return 1;
}
