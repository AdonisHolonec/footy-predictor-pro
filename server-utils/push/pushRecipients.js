/**
 * Shared reads for every push sender (daily digest, ticket events).
 *
 * PostgREST caps a response at its max-rows, so subscriptions are paged
 * explicitly, and id lists are chunked so an in() filter keeps the URL short.
 */

/** PostgREST caps a response at its max-rows: page explicitly so nobody is dropped. */
export const SUBSCRIPTION_PAGE_SIZE = 1000;
/** ~37 chars per uuid: 100 ids keep an in() filter well under URL limits. */
export const IN_CHUNK = 100;

export async function read(promise, what) {
  const { data, error } = await promise;
  if (error) throw new Error(`${what}: ${error.message || "read_failed"}`);
  return data || [];
}

export function chunks(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function groupBy(rows, key) {
  const map = new Map();
  for (const r of rows || []) {
    const k = String(r[key]);
    map.set(k, [...(map.get(k) || []), r]);
  }
  return map;
}

export async function readInChunks(ids, buildQuery, what) {
  const parts = [];
  for (const part of chunks(ids, IN_CHUNK)) parts.push(...(await read(buildQuery(part), what)));
  return parts;
}

export async function readAllSubscriptions(supabase, pageSize = SUBSCRIPTION_PAGE_SIZE) {
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const page = await read(
      supabase
        .from("push_subscriptions")
        .select("id, user_id, endpoint, p256dh, auth, failure_count")
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1),
      "push_subscriptions"
    );
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
