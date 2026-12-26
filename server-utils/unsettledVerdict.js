/**
 * When does a pick stop waiting for a result?
 *
 * The database keeps `validation = 'pending'` for two different facts: "not known
 * yet" and "never will be". A cancelled match has no result to wait for, and some
 * competitions never publish the corners or shots a pick is graded on. Those rows
 * read as pending for ever, or as nothing at all.
 *
 * The distinction is DERIVED, never stored: if the result does arrive later the
 * settlement writes it and the row simply stops being closed. Shared by the sync
 * (what still deserves a provider call) and the app (what to tell the user).
 */

/** Statuses of a match that was not played to its end. Postponed ones may still be. */
export const TERMINAL_NON_FINAL_STATUSES = new Set(["CANC", "PST", "ABD", "AWD", "WO"]);

/** Statistics land within hours; three days without them means nobody counted. */
export const RESULT_WAIT_MS = 72 * 60 * 60 * 1000;

const upper = (status) => String(status ?? "").trim().toUpperCase();

/** True for an ungraded pick that nothing is going to grade any more. */
export function isClosedWithoutResult({ status, kickoff }, now = Date.now()) {
  if (TERMINAL_NON_FINAL_STATUSES.has(upper(status))) return true;
  const at = Date.parse(String(kickoff ?? ""));
  return Number.isFinite(at) && now - at > RESULT_WAIT_MS;
}

/**
 * True once a finished row has gone the whole wait without changing. Measured from
 * the last write, not the kickoff, so a match whose final score was only recovered
 * weeks later still gets its full wait for statistics.
 */
export function isResultWaitOver(updatedAt, now = Date.now()) {
  const at = Date.parse(String(updatedAt ?? ""));
  return Number.isFinite(at) && now - at > RESULT_WAIT_MS;
}
