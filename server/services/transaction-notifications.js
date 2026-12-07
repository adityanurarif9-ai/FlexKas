import { transactionNotices } from "../../src/transaction-notices.js";
import { sendToSubscriptions } from "./push.js";

export async function processTransactionNotices(
  repo,
  { deliver = sendToSubscriptions, now = Date.now() } = {},
) {
  const since = new Date(now - 10 * 60 * 1000).toISOString();
  const [events, state, profiles] = await Promise.all([
    repo.transactionEvents({ since, limit: 100 }),
    repo.walletState(),
    repo.profiles(),
  ]);

  let sent = 0,
    failed = 0;

  for (const profile of profiles) {
    const notices = transactionNotices(events, state, profile);
    if (!notices.length) continue;

    const subs = await repo.pushSubscriptions(profile.user_id);
    if (!subs.length) continue; // The inbox exists regardless of device permission.

    for (const notice of notices) {
      if (!(await repo.claimTransactionNotice(notice.eventId, profile.user_id)))
        continue;
      let result;
      try {
        result = await deliver(
          subs,
          {
            title: notice.title,
            body: "Ada catatan kas baru di FlexKas. Buka aplikasi untuk melihat detailnya.",
            tag: "flexkas-transaction-" + notice.eventId,
            data: {
              url: "/?page=notifications",
              userId: profile.user_id,
              kind: notice.kind,
            },
          },
          { remove: (id) => repo.deletePushSubscription(id) },
        );
      } catch {
        result = { sent: 0, failed: subs.length };
      }
      sent += result.sent;
      failed += result.failed;
      await repo.updateTransactionDelivery(
        notice.eventId,
        profile.user_id,
        result.sent > 0 ? "sent" : "failed",
      );
    }
  }
  return { sent, failed };
}