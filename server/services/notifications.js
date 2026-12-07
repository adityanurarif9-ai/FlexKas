import { transactionNotices } from "../../src/transaction-notices.js";
import { ACCOUNT_KEYS, jakartaDate } from "../../src/account-policy.js";
import { inboxFromHistory } from "../../src/notification-policy.js";
import { sendToSubscriptions } from "./push.js";

export function requireReminderAdmin(profile) {
  if (profile?.member_key !== "fakhri" || profile?.access_role !== "admin")
    throw Object.assign(
      new Error("Hanya Fakhri yang dapat mengirim atau menguji pengingat."),
      { status: 403 },
    );
}

export function reminderRequest(body) {
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      throw Object.assign(new Error("Permintaan pengingat tidak valid."), {
        status: 400,
      });
    }
  }
  body ||= {};
  if (
    Array.isArray(body) ||
    typeof body !== "object" ||
    Object.keys(body).some((k) => !["memberKey", "periodId"].includes(k))
  )
    throw Object.assign(new Error("Permintaan pengingat tidak valid."), {
      status: 400,
    });
  if (body.memberKey !== undefined && !ACCOUNT_KEYS.includes(body.memberKey))
    throw Object.assign(new Error("Akun tujuan tidak valid."), { status: 400 });
  if (body.periodId !== undefined && !/^\d{4}-W\d{2}$/.test(body.periodId))
    throw Object.assign(new Error("Minggu tujuan tidak valid."), {
      status: 400,
    });
  return { memberKey: body.memberKey || null, periodId: body.periodId || null };
}

export async function listNotifications(repo, profile) {
  const [state, deliveries, test, events] = await Promise.all([
    repo.walletState(),
    repo.remindersFor(profile.user_id),
    repo.testLimitFor(profile.user_id),
    repo.transactionEvents({ limit: 100 }),
  ]);
  return {
    notifications: [
      ...inboxFromHistory(state, profile, deliveries, test),
      ...transactionNotices(events, state, profile),
    ]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 100),
    date: jakartaDate(),
    serverTime: new Date().toISOString(),
  };
}

export async function sendTestReminder(
  repo,
  actor,
  memberKey,
  { deliver = sendToSubscriptions } = {},
) {
  requireReminderAdmin(actor);
  memberKey ||= actor.member_key;
  if (!ACCOUNT_KEYS.includes(memberKey))
    throw Object.assign(new Error("Akun tujuan tidak valid."), { status: 400 });

  const target = await repo.userByMemberKey(memberKey);
  if (!target)
    throw Object.assign(new Error("Akun tujuan belum tersedia."), {
      status: 409,
    });

  if (!(await repo.claimPushTest(target.user_id)))
    throw Object.assign(
      new Error("Tunggu satu menit sebelum mengirim tes ke akun ini lagi."),
      { status: 429 },
    );

  const subs = await repo.pushSubscriptions(target.user_id);
  let result = { sent: 0, failed: 0 };
  if (subs.length) {
    try {
      result = await deliver(
        subs,
        {
          title: "Tes pengingat FlexKas",
          body: "Ini hanya tes notifikasi. Pesan uji tetap dapat diterima saat iuran sudah lunas.",
          tag: "flexkas-push-test",
          data: { url: "/?page=notifications", userId: target.user_id, kind: "test" },
        },
        { remove: (id) => repo.deletePushSubscription(id) },
      );
    } catch {
      result = { sent: 0, failed: subs.length };
    }
  }
  return {
    ...result,
    inbox: 1,
    memberKey,
    deviceRegistered: subs.length > 0,
  };
}