import webpush from "web-push";
import { jakartaDate, reminderTargets } from "../../src/account-policy.js";
import { allowedEndpoint } from "../push.js";

function pushOptions() {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY)
    throw Object.assign(
      new Error("Pengingat HP belum dikonfigurasi pengelola."),
      { status: 503 },
    );
  return {
    TTL: 3600,
    urgency: "normal",
    timeout: 10000,
    vapidDetails: {
      subject: process.env.VAPID_SUBJECT || "https://flexkas.flexbox.web.id",
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
    },
  };
}

export async function sendToSubscriptions(
  subscriptions,
  payload,
  { send = webpush.sendNotification.bind(webpush), remove = null } = {},
) {
  const options = pushOptions();
  let sent = 0,
    failed = 0;
  for (const row of subscriptions) {
    if (!allowedEndpoint(row.endpoint)) {
      failed++;
      continue;
    }
    try {
      await send(
        {
          endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
        },
        JSON.stringify(payload),
        options,
      );
      sent++;
    } catch (error) {
      failed++;
      if ([404, 410].includes(error.statusCode) && remove)
        await remove(row.id).catch(() => {});
    }
  }
  return { sent, failed };
}

export async function processReminders(
  repo,
  {
    date = jakartaDate(),
    deliver = sendToSubscriptions,
    memberKey = null,
    periodId = null,
  } = {},
) {
  const state = await repo.walletState();
  const profiles = await repo.profiles();

  if (periodId) {
    const period = state.duesPeriods.find((p) => p.id === periodId);
    if (!period)
      throw Object.assign(new Error("Minggu iuran tidak ditemukan."), {
        status: 400,
      });
    if (period.start > date)
      throw Object.assign(
        new Error(
          "Minggu ini belum jatuh tempo. Gunakan Tes pengingat untuk pengecekan.",
        ),
        { status: 409 },
      );
  }
  if (memberKey && !profiles.some((p) => p.member_key === memberKey))
    throw Object.assign(new Error("Akun tujuan belum tersedia."), {
      status: 409,
    });

  const rows = profiles
    .filter((p) => !memberKey || p.member_key === memberKey)
    .map((p) => ({
      ...p,
      access_role: p.member_key === "fakhri" ? "admin" : "viewer",
    }));
  const targets = reminderTargets(state, rows, date, periodId);

  let notified = 0,
    devices = 0,
    skipped = 0,
    failed = 0,
    withoutDevice = 0;

  for (const { profile, due } of targets) {
    if (!(await repo.claimReminder(profile.user_id, due.period.id, date))) {
      skipped++;
      continue;
    }
    await repo.markReminderSent(profile.user_id, due.period.id, date);
    notified++;

    const subscriptions = await repo.pushSubscriptions(profile.user_id);
    if (!subscriptions.length) {
      withoutDevice++;
      continue;
    }
    try {
      const result = await deliver(
        subscriptions,
        {
          title: "Pengingat iuran FlexKas",
          body: "Iuran belum lunas. Buka FlexKas untuk melihat detailnya.",
          tag: "flexkas-dues-" + due.period.id,
          data: {
            url: "/?page=notifications",
            userId: profile.user_id,
            periodId: due.period.id,
            kind: "dues",
          },
        },
        { remove: (id) => repo.deletePushSubscription(id) },
      );
      devices += result.sent;
      failed += result.failed;
    } catch {
      failed += subscriptions.length;
    }
  }

  return {
    eligible: targets.length,
    notified,
    devices,
    skipped,
    failed,
    withoutDevice,
  };
}