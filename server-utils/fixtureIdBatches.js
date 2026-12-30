/**
 * How many matches one `/fixtures?ids=` request may name. This is the provider's limit: one
 * id more and it refuses the whole request, so nobody gets an answer, not even the first 20.
 */
export const FIXTURE_IDS_PER_CALL = 20;

/** Ids in groups the provider accepts, in the order they came. */
export function fixtureIdBatches(ids) {
  const batches = [];
  for (let i = 0; i < ids.length; i += FIXTURE_IDS_PER_CALL) batches.push(ids.slice(i, i + FIXTURE_IDS_PER_CALL));
  return batches;
}
