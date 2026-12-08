import test from "node:test";
import assert from "node:assert/strict";
import { transactionNotices } from "../src/transaction-notices.js";
import { visibleNotifications } from "../src/notification-policy.js";
import { processTransactionNotices } from "../server/services/transaction-notifications.js";

test("transaction inbox groups bulk payments and scopes notifications per member", () => {
  const profile = { user_id: "adit" };
  const state = {
    transactions: [
      { id: "a", type: "income", title: "Iuran Adit", amount: 5000, date: "2026-12-03" },
      { id: "b", type: "income", title: "Iuran Adit", amount: 5000, date: "2026-12-03" },
      { id: "c", type: "expense", title: "Beli kertas", amount: 2000, date: "2026-12-03" },
    ],
  };
  const events = [
    { id: "e1", kind: "income", transaction_ids: ["a", "b"], created_at: "2026-12-03T10:00:00Z" },
    { id: "e2", kind: "expense", transaction_ids: ["c"], created_at: "2026-12-03T10:01:00Z" },
  ];
  const notices = transactionNotices(events, state, profile);
  assert.equal(notices.length, 2);
  assert.match(notices[0].body, /2 catatan pemasukan.*10.000/);
  assert.match(notices[1].body, /Beli kertas.*2.000.*3 Des 2026/);
  assert.equal(visibleNotifications(notices, state, profile).length, 2);
  assert.equal(visibleNotifications(notices, state, { user_id: "other" }).length, 0);
  assert.equal(transactionNotices(events, { transactions: [] }, profile).length, 0);
});

test("PostgreSQL transaction events deliver once to each opted-in account", async () => {
  const now = Date.now();
  const events = [{
    id: "event-1",
    kind: "income",
    transaction_ids: ["tx-1"],
    created_at: new Date(now).toISOString(),
  }];
  const state = {
    transactions: [{ id: "tx-1", type: "income", title: "Kas", amount: 5000, date: "2026-12-03" }],
  };
  const profiles = [
    { user_id: "admin", member_key: "fakhri" },
    { user_id: "viewer", member_key: "adit" },
    { user_id: "no-device", member_key: "bima" },
  ];
  const claims = new Set();
  const sent = [];
  const repo = {
    transactionEvents: async () => events,
    walletState: async () => state,
    profiles: async () => profiles,
    pushSubscriptions: async (userId) => userId === "no-device" ? [] : [{ id: `device-${userId}`, user_id: userId }],
    claimTransactionNotice: async (eventId, userId) => {
      const key = `${eventId}:${userId}`;
      if (claims.has(key)) return false;
      claims.add(key);
      return true;
    },
    updateTransactionDelivery: async () => {},
  };
  const deliver = async (subscriptions, payload) => {
    assert.equal(subscriptions[0].id, `device-${payload.data.userId}`);
    sent.push(payload);
    return { sent: 1, failed: 0 };
  };
  assert.deepEqual(await processTransactionNotices(repo, { deliver, now }), { sent: 2, failed: 0 });
  assert.deepEqual(await processTransactionNotices(repo, { deliver, now }), { sent: 0, failed: 0 });
  assert.deepEqual(sent.map((notice) => notice.data.userId), ["admin", "viewer"]);
  assert.equal(claims.size, 2);
});
