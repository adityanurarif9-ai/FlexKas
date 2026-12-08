import test from "node:test";
import assert from "node:assert/strict";
import {
  recoveryEmail,
  recoveryTokens,
  requestRecovery,
  establishRecovery,
  completeRecovery,
} from "../src/recovery.js";
import { loginEmail, canManage } from "../src/account-policy.js";
test("Gmail login normalization never grants a team role", () => {
  assert.equal(loginEmail(" Person@Gmail.com "), "person@gmail.com");
  assert.equal(canManage({ member_key: "adit", access_role: "admin" }), false);
  for (const value of [
    "bad@gmail.com.evil.test",
    "a b@gmail.com",
    "someone@example.test",
  ])
    assert.throws(() => loginEmail(value));
  assert.equal(recoveryEmail(" Person@gmail.com "), "person@gmail.com");
  assert.throws(() => recoveryEmail("adit@flexboxstudio.site"));
});
test("recovery requires complete recovery tokens and rejects expired or unrelated callbacks", () => {
  assert.equal(recoveryTokens(""), null);
  assert.deepEqual(
    recoveryTokens("#token=one-time-token"),
    { token: "one-time-token" },
  );
  for (const hash of [
    "#type=recovery",
    "#type=recovery&access_token=a&refresh_token=b",
    "#error=access_denied&error_code=otp_expired",
  ])
    assert.throws(() => recoveryTokens(hash));
});
test("recovery request, verification, and password change use standalone API endpoints", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (path, options) => {
    calls.push({ path, options, body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  try {
    await requestRecovery(" Person@gmail.com ");
    const token = await establishRecovery({ token: "one-time-token" });
    await completeRecovery(token.token, "Password123456", "Password123456");
    assert.deepEqual(calls.map(({ path }) => path), [
      "/api/auth/recovery/request",
      "/api/auth/recovery/verify",
      "/api/auth/recovery/complete",
    ]);
    assert.equal(calls[0].body.email, "person@gmail.com");
    assert.equal(calls[1].body.token, "one-time-token");
    assert.equal(calls[2].body.token, "one-time-token");
    assert.equal(calls[2].body.password, "Password123456");
    assert.equal(calls.every(({ options }) => options.credentials === "include"), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("recovery reports API errors and validates password before sending", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: "expired" }), { status: 410 });
  try {
    await assert.rejects(establishRecovery({ token: "expired" }), /expired/);
    await assert.rejects(completeRecovery("t", "short", "short"), /12 karakter/);
    await assert.rejects(completeRecovery("t", "Password123456", "different"), /belum sama/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
