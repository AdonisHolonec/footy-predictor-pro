import assert from "node:assert/strict";
import test from "node:test";
import { mapUserIdsToEmails } from "../server-utils/adminUserEmails.js";

function authServer(users, { listFails = false } = {}) {
  const calls = { list: 0, one: 0 };
  return {
    calls,
    client: {
      auth: {
        admin: {
          listUsers: async ({ page, perPage }) => {
            calls.list += 1;
            if (listFails) return { data: { users: [] }, error: { message: "Database error finding users" } };
            return { data: { users: users.slice((page - 1) * perPage, page * perPage) }, error: null };
          },
          getUserById: async (id) => {
            calls.one += 1;
            const user = users.find((u) => u.id === id);
            return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: "not found" } };
          }
        }
      }
    }
  };
}
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `u${i}`, email: ` u${i}@example.test ` }));

test("all the accounts of the panel take one request", async () => {
  const server = authServer(people(40));
  const map = await mapUserIdsToEmails(server.client, people(40).map((p) => p.id));
  assert.equal(map.size, 40);
  assert.equal(map.get("u7"), "u7@example.test");
  assert.deepEqual(server.calls, { list: 1, one: 0 });
});

test("one or two accounts are read directly, without the whole list", async () => {
  const server = authServer(people(40));
  assert.deepEqual([...(await mapUserIdsToEmails(server.client, ["u3", "u3", " u5 ", ""]))], [["u3", "u3@example.test"], ["u5", "u5@example.test"]]);
  assert.deepEqual(server.calls, { list: 0, one: 2 });
});

test("more accounts than a page are followed to the end, and no further than needed", async () => {
  const server = authServer(people(2500));
  const map = await mapUserIdsToEmails(server.client, ["u1", "u2", "u3", "u1400"]);
  assert.equal(map.get("u1400"), "u1400@example.test");
  assert.deepEqual(server.calls, { list: 2, one: 0 });
});

test("when the list cannot be read, each account still is", async () => {
  const server = authServer(people(6), { listFails: true });
  assert.equal((await mapUserIdsToEmails(server.client, people(6).map((p) => p.id))).size, 6);
  assert.equal(server.calls.one, 6);
});

test("a deleted account or one without an email is simply absent", async () => {
  const server = authServer([...people(4), { id: "phone", email: null }]);
  const map = await mapUserIdsToEmails(server.client, ["u0", "u1", "u2", "u3", "phone", "gone"]);
  assert.equal(map.size, 4);
  assert.equal(map.has("phone") || map.has("gone"), false);
  assert.equal((await mapUserIdsToEmails(null, ["u1"])).size, 0);
});
