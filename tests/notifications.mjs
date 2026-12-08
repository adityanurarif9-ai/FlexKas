import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { initialTeam } from "../src/team.js";
import {
  inboxFromHistory,
  visibleNotifications,
} from "../src/notification-policy.js";
import { notificationStore } from "../src/notification-store.js";
import {
  requireReminderAdmin,
  reminderRequest,
  sendTestReminder,
  listNotifications,
} from "../server/services/notifications.js";

const viewer = { user_id: "adit-id", member_key: "adit", access_role: "viewer" };
const admin = { user_id: "fakhri-id", member_key: "fakhri", access_role: "admin" };
const history = (userId = viewer.user_id) => ({
  user_id: userId,
  period_id: "2026-W02",
  day_jakarta: "2026-11-02",
  status: "sent",
  updated_at: "2026-11-02T11:00:00Z",
});

test("inbox hides paid-dues reminders, scopes history per account, and retains tests", () => {
  const state = initialTeam();
  let rows = inboxFromHistory(state, viewer, [history(), history("other-id")], {
    user_id: viewer.user_id,
    last_test_at: "2026-11-02T12:00:00Z",
  });
  assert.deepEqual(rows.map((row) => row.kind), ["test", "dues"]);
  state.transactions = [{
    id: "paid",
    type: "income",
    category: "Iuran",
    memberId: "flexbox-adit",
    duesPeriod: "2026-W02",
    amount: 5000,
  }];
  assert.deepEqual(visibleNotifications(rows, state, viewer).map((row) => row.kind), ["test"]);
  assert.deepEqual(visibleNotifications(rows, state, { ...viewer, user_id: "other-id" }), []);
});

test("only Fakhri may send test reminders and request fields are validated", async () => {
  assert.throws(() => requireReminderAdmin(viewer), (error) => error.status === 403);
  assert.throws(() => requireReminderAdmin({ ...viewer, access_role: "admin" }), (error) => error.status === 403);
  assert.throws(() => reminderRequest({ memberKey: "adit", test: true }), (error) => error.status === 400);
  assert.throws(() => reminderRequest({ memberKey: "outsider" }), (error) => error.status === 400);
  assert.throws(() => reminderRequest({ periodId: "bad" }), (error) => error.status === 400);

  const sent = [];
  let claimed = true;
  const repo = {
    userByMemberKey: async (key) => ({ user_id: `${key}-id`, member_key: key }),
    claimPushTest: async () => claimed,
    pushSubscriptions: async (userId) => [{ id: "device", user_id: userId }],
  };
  await assert.rejects(sendTestReminder(repo, viewer, "adit"), (error) => error.status === 403);
  const result = await sendTestReminder(repo, admin, "adit", {
    deliver: async (subscriptions, payload) => {
      assert.equal(subscriptions[0].user_id, "adit-id");
      sent.push(payload);
      return { sent: 1, failed: 0 };
    },
  });
  assert.equal(result.inbox, 1);
  assert.equal(result.sent, 1);
  assert.equal(sent[0].data.userId, "adit-id");
  assert.equal(sent[0].data.kind, "test");
  claimed = false;
  await assert.rejects(sendTestReminder(repo, admin, "adit"), (error) => error.status === 429);
});

test("test notification remains in inbox when there is no subscribed device", async () => {
  const repo = {
    userByMemberKey: async () => ({ user_id: "adit-id", member_key: "adit" }),
    claimPushTest: async () => true,
    pushSubscriptions: async () => [],
  };
  const result = await sendTestReminder(repo, admin, "adit", {
    deliver: async () => assert.fail("No push should be attempted"),
  });
  assert.equal(result.inbox, 1);
  assert.equal(result.deviceRegistered, false);
});

test("notification API service returns authenticated user's inbox history", async () => {
  const state = initialTeam();
  const repo = {
    walletState: async () => state,
    remindersFor: async (userId) => {
      assert.equal(userId, viewer.user_id);
      return [history(), history("other-id")];
    },
    testLimitFor: async (userId) => {
      assert.equal(userId, viewer.user_id);
      return null;
    },
    transactionEvents: async () => [],
  };
  const result = await listNotifications(repo, viewer);
  assert.equal(result.notifications.length, 1);
  assert.equal(result.notifications[0].periodId, "2026-W02");
  assert.equal(typeof result.serverTime, "string");
});

test("read and sound-announced preferences stay per account and survive blocked storage", () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) || null,
    setItem: (key, value) => data.set(key, value),
  };
  const adit = notificationStore("adit-id", storage);
  const rainer = notificationStore("rainer-id", storage);
  adit.markRead(["message"]);
  assert.equal(adit.isRead("message"), true);
  assert.equal(rainer.isRead("message"), false);
  adit.markAnnounced(["new"]);
  assert.equal(adit.newUnread([{ id: "new" }]).length, 0);
  const blocked = notificationStore("private", {
    getItem() { throw Error("blocked"); },
    setItem() { throw Error("blocked"); },
  });
  blocked.markRead(["private"]);
  assert.equal(blocked.isRead("private"), true);
});

test("service worker closes paid alerts only for the matching member", async () => {
  const listeners = {};
  const closed = [];
  const notifications = [
    { data: { userId: "adit-id", periodId: "2026-W02", kind: "dues" }, close: () => closed.push("paid") },
    { data: { userId: "adit-id", periodId: "2026-W02", kind: "test" }, close: () => closed.push("test") },
    { data: { userId: "other-id", periodId: "2026-W02", kind: "dues" }, close: () => closed.push("other") },
  ];
  const self = {
    addEventListener: (name, handler) => (listeners[name] = handler),
    registration: { getNotifications: async () => notifications },
  };
  vm.runInNewContext(await readFile(new URL("../public/sw-push.js", import.meta.url), "utf8"), { self, URL });
  let finished;
  listeners.message({
    data: { type: "FLEXKAS_CLEAR_PAID", userId: "adit-id", periodIds: ["2026-W02"] },
    waitUntil: (promise) => (finished = promise),
  });
  await finished;
  assert.deepEqual(closed, ["paid"]);
});
