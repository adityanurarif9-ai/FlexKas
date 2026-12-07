import test from "node:test";
import assert from "node:assert/strict";
import {
  recoveryEmail,
  recoveryTokens,
  requestRecovery,
  establishRecovery,
  completeRecovery,
  RECOVERY_REDIRECT,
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
    recoveryTokens("#type=recovery&access_token=a&refresh_token=b"),
    { access_token: "a", refresh_token: "b" },
  );
  for (const hash of [
    "#type=recovery",
    "#type=signup&access_token=a&refresh_token=b",
    "#error=access_denied&error_code=otp_expired",
  ])
    assert.throws(() => recoveryTokens(hash));
});
test("reset requests use the fixed trusted redirect and propagate delivery failure", async () => {
  let args;
  const client = {
    auth: {
      resetPasswordForEmail: async (...a) => {
        args = a;
        return { error: null };
      },
    },
  };
  await requestRecovery(client, " Person@gmail.com ");
  assert.deepEqual(args, [
    "person@gmail.com",
    { redirectTo: RECOVERY_REDIRECT },
  ]);
  client.auth.resetPasswordForEmail = async () => ({
    error: new Error("delivery failed"),
  });
  await assert.rejects(
    requestRecovery(client, "person@gmail.com"),
    /delivery failed/,
  );
});
test("recovery verifies server identity before offering password update", async () => {
  let updates = 0;
  const client = {
    auth: {
      setSession: async () => ({ data: { session: {} }, error: null }),
      getUser: async () => ({
        data: { user: null },
        error: new Error("invalid"),
      }),
      updateUser: async () => {
        updates++;
        return { error: null };
      },
    },
  };
  await assert.rejects(
    establishRecovery(client, { access_token: "x", refresh_token: "y" }),
    /tidak valid/,
  );
  await assert.rejects(
    completeRecovery(client, "Password123456", "Password123456"),
    /berakhir/,
  );
  assert.equal(updates, 0);
  client.auth.getUser = async () => ({
    data: { user: { id: "member" } },
    error: null,
  });
  await assert.rejects(
    completeRecovery(client, "short", "short"),
    /12 karakter/,
  );
  await assert.rejects(
    completeRecovery(client, "Password123456", "different"),
    /belum sama/,
  );
  await completeRecovery(client, "Password123456", "Password123456");
  assert.equal(updates, 1);
});
