import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.js";

const profile = {
  user_id: "11111111-1111-1111-1111-111111111111",
  member_key: "adit",
  display_name: "Adit",
  display_role: "Leader",
  access_role: "viewer",
  login_email: "adit@flexboxstudio.site",
  status: "active",
  password_reset_required: false,
};

function createPoolFixture() {
  const writes = [];
  const pool = {
    writes,
    async query(sql, params = []) {
      const text = String(sql);
      if (/update public\.app_refresh_sessions s/.test(text))
        return { rows: [{ user_id: profile.user_id }], rowCount: 1 };
      if (/where u\.id = \$1/.test(text)) return { rows: [profile], rowCount: 1 };
      if (/insert into public\.flex_push_subscriptions/.test(text)) {
        writes.push({ operation: "insert", params });
        return { rows: [{ id: "subscription-id" }], rowCount: 1 };
      }
      if (/delete from public\.flex_push_subscriptions/.test(text)) {
        writes.push({ operation: "delete", params });
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    async end() {},
  };
  return pool;
}

async function startServer(app) {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("push subscription endpoints use the session identity and exact client contract", async () => {
  const pool = createPoolFixture();
  const app = createApp({ env: { NODE_ENV: "test" }, pool });
  const server = await startServer(app);
  const cookie = "flexkas_session=opaque-test-token";
  const endpoint = "https://fcm.googleapis.com/flexkas-device";
  const keys = { p256dh: "p".repeat(60), auth: "a".repeat(24) };
  try {
    const noSession = await fetch(`${server.origin}/api/push/subscriptions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint, ...keys }),
    });
    assert.equal(noSession.status, 401);

    const created = await fetch(`${server.origin}/api/push/subscriptions`, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint, ...keys, user_id: "attacker", role: "admin" }),
    });
    assert.equal(created.status, 200);
    assert.deepEqual(await created.json(), { ok: true, id: "subscription-id" });
    assert.deepEqual(pool.writes[0], {
      operation: "insert",
      params: [profile.user_id, endpoint, keys.p256dh, keys.auth],
    });

    const removed = await fetch(`${server.origin}/api/push/subscriptions`, {
      method: "DELETE",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint }),
    });
    assert.equal(removed.status, 200);
    assert.deepEqual(pool.writes[1], {
      operation: "delete",
      params: [profile.user_id, endpoint],
    });

    const oldAlias = await fetch(`${server.origin}/api/push-test`, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(oldAlias.status, 404);
  } finally {
    await server.close();
  }
});
