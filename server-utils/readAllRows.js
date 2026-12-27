/**
 * Read every row of a query, one bounded page at a time.
 *
 * Two limits make a single large select unsafe here. The database cancels any
 * statement after 8 s, and the API cuts every answer at 1000 rows without saying
 * so — a caller asking for 20000 gets 1000 and no error. Walking a unique key
 * keeps each statement short and makes the end of the data visible.
 *
 * Newest keys first, so that hitting `maxRows` drops the oldest rows.
 *
 * @param {() => object} buildQuery
 *   returns a fresh, filtered supabase query (select + filters, no order or limit);
 *   its select must include `key`
 * @param {{ key: string, pageSize?: number, maxRows?: number }} options
 *   `key` must be unique and not null; `pageSize` must stay at or under the API's 1000
 * @returns {Promise<object[]>}
 */
export async function readAllRows(buildQuery, { key, pageSize = 1000, maxRows = Infinity }) {
  const rows = [];
  let cursor = null;
  while (rows.length < maxRows) {
    const limit = Math.min(pageSize, maxRows - rows.length);
    let query = buildQuery();
    if (cursor !== null) query = query.lt(key, cursor);
    const { data, error } = await query.order(key, { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    const page = data || [];
    rows.push(...page);
    if (page.length < limit) break;
    cursor = page[page.length - 1][key];
    if (cursor == null) throw new Error(`readAllRows: '${key}' is missing from the selected columns`);
  }
  return rows;
}
