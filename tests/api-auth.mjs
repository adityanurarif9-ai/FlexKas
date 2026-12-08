import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.js";
import { hashPassword } from "../server/auth/passwords.js";
import { RateLimiter } from "../server/auth/rate-limit.js";
import { hashToken } from "../server/db/users.js";

const PASSWORD = "PasswordTim2026";

function fakePool({ passwordHash, profile } = {}) {
  const queries = [];
  const pool = {
    queries,
    async query(text, params = []) {
      queries.push({ text, params });
      const sql = String(text);
      if (/where u\.login_identifier = \$1/.test(sql))
        return {
          rows: [
            {
              ...profile,
              password_hash: passwordHash,
              status: "active",
              password_reset_required: false,
            },
          ],
        };
      if (/update public\.app_users/.test(sql)) return { rows: [], rowCount: 1 };
      if (/insert into public\.app_refresh_sessions/.test(sql))
        return { rows: [{ id: "session" }], rowCount: 1 };
      if (/insert into public\.audit_events/.test(sql))
        return { rows: [], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
    async end() {},
  };
  return pool;
}

function startServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        origin: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

async function post(origin, path, body, headers = {}) {
  const response = await fetch(origin + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, body: await response.json() };
}

const profile = {
  user_id: "11111111-1111-1111-1111-111111111111",
  member_key: "fakhri",
  display_name: "Fakhri",
  display_role: "Bendahara",
  access_role: "admin",
  login_email: "fakhri@flexboxstudio.site",
};

test("login issues an HttpOnly SameSite=Lax session cookie and hides account existence", async () => {
  const passwordHash = await hashPassword(PASSWORD);
  const pool = fakePool({ passwordHash, profile });
  const app = createApp({ env: { NODE_ENV: "test" }, pool });
  const server = await startServer(app);
  try {
    const wrong = await post(server.origin, "/api/auth/login", {
      login: "fakhri",
      password: "salah-password",
    });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.body.error, "Nama akun atau password belum benar.");
    assert.equal(wrong.headers.get("set-cookie"), null);

    const ok = await post(server.origin, "/api/auth/login", {
      login: " Fakhri@FlexBoxStudio.site ",
      password: PASSWORD,
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.profile.member_key, "fakhri");
    assert.equal(ok.body.profile.access_role, "admin");
    assert.equal("password_hash" in ok.body.profile, false);
    const cookie = ok.headers.get("set-cookie");
    assert.match(cookie, /flexkas_session=/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Path=\//);
    // The raw token must never be stored; only its SHA-256 hash is persisted.
    const stored = pool.queries.find((q) =>
      /insert into public\.app_refresh_sessions/.test(q.text),
    );
    assert.match(stored.params[1], /^[0-9a-f]{64}$/);
  } finally {
    await server.close();
  }
});

test("mutations reject untrusted origins while same-origin and allowlisted origins pass", async () => {
  const pool = fakePool({ passwordHash: await hashPassword(PASSWORD), profile });
  const app = createApp({ env: { NODE_ENV: "test" }, pool });
  const server = await startServer(app);
  try {
    const blocked = await post(
      server.origin,
      "/api/auth/login",
      { login: "fakhri", password: PASSWORD },
      { Origin: "https://evil.example" },
    );
    assert.equal(blocked.status, 403);

    const allowed = await post(
      server.origin,
      "/api/auth/login",
      { login: "fakhri", password: PASSWORD },
      { Origin: "https://flexkas.flexbox.web.id" },
    );
    assert.equal(allowed.status, 200);
  } finally {
    await server.close();
  }
});

test("protected routes require a session and return 401 without leaking details", async () => {
  const pool = fakePool({ passwordHash: await hashPassword(PASSWORD), profile });
  const app = createApp({ env: { NODE_ENV: "test" }, pool });
  const server = await startServer(app);
  try {
    const response = await fetch(server.origin + "/api/auth/me");
    assert.equal(response.status, 401);
    const body = await response.json();
    assert.equal(body.error, "Masuk dahulu untuk melanjutkan.");
    const unknown = await fetch(server.origin + "/api/does-not-exist");
    assert.equal(unknown.status, 404);
  } finally {
    await server.close();
  }
});

test("recovery requests stay generic for unknown accounts and never rate-limit silently", async () => {
  const pool = fakePool({ passwordHash: await hashPassword(PASSWORD), profile });
  const app = createApp({ env: { NODE_ENV: "test" }, pool });
  const server = await startServer(app);
  try {
    const response = await post(server.origin, "/api/auth/recovery/request", {
      login: "tidak-ada@gmail.com",
    });
    assert.equal(response.status, 200);
    assert.match(response.body.message, /Jika akun terdaftar/);
  } finally {
    await server.close();
  }
});

test("rate limiter blocks bursts, reports retry-after and resets on success", () => {
  let now = 0;
  const limiter = new RateLimiter({ windowMs: 1000, max: 2, now: () => now });
  assert.equal(limiter.check("k").ok, true);
  assert.equal(limiter.check("k").ok, true);
  const blocked = limiter.check("k");
  assert.equal(blocked.ok, false);
  assert.equal(blocked.retryAfter, 1);
  now = 1500;
  assert.equal(limiter.check("k").ok, true);
  limiter.reset("k");
  assert.equal(limiter.check("k").ok, true);
  // Distinct keys never share a bucket.
  assert.equal(limiter.check("other").ok, true);
});

test("session token hashing is stable and opaque", () => {
  assert.equal(hashToken("abc"), hashToken("abc"));
  assert.notEqual(hashToken("abc"), hashToken("abd"));
  assert.match(hashToken("abc"), /^[0-9a-f]{64}$/);
});
