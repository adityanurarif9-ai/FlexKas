import test from "node:test";
import assert from "node:assert/strict";
import {
  deletePushSubscription,
  pushSubscriptionBody,
  registerPushSubscription,
  sendReminders,
  testPush,
} from "../src/push-client.js";

const subscription = {
  endpoint: "https://fcm.googleapis.com/flexkas-device",
  toJSON: () => ({
    keys: { p256dh: "p".repeat(60), auth: "a".repeat(24) },
  }),
};

test("push registration uses the standalone API and leaves account identity to the session", async () => {
  const calls = [];
  const request = async (...args) => calls.push(args);
  await registerPushSubscription(subscription, request);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "/api/push/subscriptions");
  assert.equal(calls[0][1], "POST");
  assert.deepEqual(calls[0][2], {
    endpoint: subscription.endpoint,
    p256dh: "p".repeat(60),
    auth: "a".repeat(24),
  });
  assert.equal("user_id" in calls[0][2], false);
});

test("push removal is scoped by the backend session and subscription endpoint", async () => {
  const calls = [];
  await deletePushSubscription(subscription, async (...args) => calls.push(args));
  assert.deepEqual(calls, [[
    "/api/push/subscriptions",
    "DELETE",
    { endpoint: subscription.endpoint },
  ]]);
});

test("incomplete browser subscription keys are rejected before API access", () => {
  assert.throws(() => pushSubscriptionBody({ endpoint: subscription.endpoint }), /tidak lengkap/);
});

test("reminder controls use the canonical standalone API routes", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (path, options) => {
    calls.push({ path, options, body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  try {
    await testPush("adit");
    await sendReminders("bima", "2026-W02");
    assert.deepEqual(calls.map(({ path }) => path), [
      "/api/reminders/test",
      "/api/reminders/send",
    ]);
    assert.deepEqual(calls.map(({ body }) => body), [
      { memberKey: "adit" },
      { memberKey: "bima", periodId: "2026-W02" },
    ]);
    assert.equal(calls.every(({ options }) => options.credentials === "include"), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
