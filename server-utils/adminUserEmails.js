/** Resolve auth user emails for admin views (service role only). */

/** From this many accounts on, one list costs the server less than a request for each. */
const LIST_FROM = 4;
/** The largest page Supabase Auth serves. */
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;
const BATCH_SIZE = 12;

const emailOf = (user) => (typeof user?.email === "string" ? user.email.trim() : "");

/** Reads pages until every wanted account was seen. False when a page could not be read. */
async function readFromList(admin, wanted, map) {
  const missing = new Set(wanted);
  for (let page = 1; page <= MAX_PAGES && missing.size; page += 1) {
    const { data, error } = await admin.listUsers({ page, perPage: PAGE_SIZE });
    if (error) return false;
    const users = data?.users ?? [];
    for (const user of users) {
      if (!missing.delete(String(user?.id))) continue;
      const email = emailOf(user);
      if (email) map.set(String(user.id), email);
    }
    if (users.length < PAGE_SIZE) break;
  }
  return true;
}

async function readOneByOne(admin, ids, map) {
  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    await Promise.all(
      ids.slice(i, i + BATCH_SIZE).map(async (id) => {
        try {
          const { data, error } = await admin.getUserById(id);
          const email = error ? "" : emailOf(data?.user);
          if (email) map.set(id, email);
        } catch {
          // An account that cannot be read is shown without an email.
        }
      })
    );
  }
}

/** @returns {Promise<Map<string, string>>} id to email; accounts without one are absent */
export async function mapUserIdsToEmails(supabaseAdmin, userIds) {
  const map = new Map();
  const unique = [...new Set((userIds || []).map((id) => String(id).trim()).filter(Boolean))];
  const admin = supabaseAdmin?.auth?.admin;
  if (!unique.length || !admin?.getUserById) return map;

  if (unique.length >= LIST_FROM && admin.listUsers) {
    const listed = await readFromList(admin, unique, map).catch(() => false);
    if (listed) return map;
  }
  await readOneByOne(admin, unique.filter((id) => !map.has(id)), map);
  return map;
}
