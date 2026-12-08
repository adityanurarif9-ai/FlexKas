import test from "node:test";
import assert from "node:assert/strict";
import { initialTeam } from "../src/team.js";
import { allowedEndpoint, authorizedCron } from "../server/push.js";
import {
  processReminders,
  sendToSubscriptions,
} from "../server/services/push.js";

test("push endpoint and cron authorization enforce trusted input", () => {
  assert.equal(allowedEndpoint("https://fcm.googleapis.com/device"), true);
  assert.equal(allowedEndpoint("https://127.0.0.1/secret"), false);
  assert.equal(allowedEndpoint("http://fcm.googleapis.com/device"), false);
  const secret = "s".repeat(32);
  assert.equal(authorizedCron(`Bearer ${secret}`, secret), true);
  assert.equal(authorizedCron("Bearer wrong", secret), false);
  assert.equal(authorizedCron(`Bearer ${secret}`, "short"), false);
});

test("reminders target unpaid members, persist inbox records, and suppress duplicates", async () => {
  const state = initialTeam();
  state.transactions = [{
    id: "paid",
    type: "income",
    category: "Iuran",
    memberId: "flexbox-adit",
    duesPeriod: "2026-W02",
    amount: 5000,
  }];
  const profiles = ["adit", "rainer", "kiandra", "bima", "fakhri"].map((member_key) => ({
    member_key,
    user_id: member_key,
  }));
  const claims = new Set();
  const logged = [];
  const received = [];
  const repo = {
    walletState: async () => state,
    profiles: async () => profiles,
    claimReminder: async (...args) => {
      const key = JSON.stringify(args);
      if (claims.has(key)) return false;
      claims.add(key);
      return true;
    },
    markReminderSent: async (...args) => logged.push(args),
    pushSubscriptions: async (userId) => userId === "kiandra" || userId === "fakhri"
      ? []
      : [{ id: userId, endpoint: `https://fcm.googleapis.com/${userId}` }],
  };
  const deliver = async (subscriptions, payload) => {
    received.push(payload.data.userId);
    assert.equal(subscriptions.length, 1);
    assert.equal(payload.body.includes("Rp"), false);
    return { sent: 1, failed: 0 };
  };

  const first = await processReminders(repo, { date: "2026-11-02", deliver });
  assert.deepEqual(received, ["rainer", "bima"]);
  assert.equal(first.notified, 3);
  assert.equal(first.withoutDevice, 1);
  assert.equal(first.skipped, 0);
  assert.equal(logged.length, 3);
  const second = await processReminders(repo, { date: "2026-11-02", deliver });
  assert.equal(second.notified, 0);
  assert.equal(received.length, 2);
});

test("reminder rejects future weeks and unknown periods", async () => {
  const repo = { walletState: async () => initialTeam(), profiles: async () => [] };
  await assert.rejects(
    processReminders(repo, { date: "2026-11-02", periodId: "2026-W03" }),
    (error) => error.status === 409,
  );
  await assert.rejects(
    processReminders(repo, { date: "2026-11-02", periodId: "2030-W01" }),
    (error) => error.status === 400,
  );
});

test("expired subscriptions are pruned and unsafe endpoints never receive a request", async () => {
  const oldPublic = process.env.VAPID_PUBLIC_KEY;
  const oldPrivate = process.env.VAPID_PRIVATE_KEY;
  process.env.VAPID_PUBLIC_KEY = "fixture";
  process.env.VAPID_PRIVATE_KEY = "fixture";
  try {
    const removed = [];
    const requests = [];
    const result = await sendToSubscriptions(
      [
        { id: "expired", endpoint: "https://fcm.googleapis.com/expired" },
        { id: "bad", endpoint: "https://127.0.0.1/secret" },
        { id: "ok", endpoint: "https://web.push.apple.com/ok" },
      ],
      { title: "Test" },
      {
        remove: async (id) => removed.push(id),
        send: async (subscription) => {
          requests.push(subscription.endpoint);
          if (subscription.endpoint.includes("expired")) throw { statusCode: 410 };
        },
      },
    );
    assert.deepEqual(removed, ["expired"]);
    assert.equal(requests.length, 2);
    assert.deepEqual(result, { sent: 1, failed: 2 });
  } finally {
    if (oldPublic === undefined) delete process.env.VAPID_PUBLIC_KEY;
    else process.env.VAPID_PUBLIC_KEY = oldPublic;
    if (oldPrivate === undefined) delete process.env.VAPID_PRIVATE_KEY;
    else process.env.VAPID_PRIVATE_KEY = oldPrivate;
  }
});
