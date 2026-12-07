import { sendToSubscriptions } from "./push.js";
import { transactionNotices } from "../src/transaction-notices.js";
export async function processTransactionNotices(
  db,
  { deliver = sendToSubscriptions, now = Date.now() } = {},
) {
  const [events, wallet, profiles] = await Promise.all([
    db
      .from("flex_transaction_events")
      .select("id,kind,transaction_ids,created_at")
      .gte("created_at", new Date(now - 10 * 60 * 1000).toISOString())
      .order("created_at", { ascending: true })
      .limit(100),
    db.from("flex_wallet").select("state").eq("singleton", true).single(),
    db.from("flex_profiles").select("user_id,member_key"),
  ]);
  if (events.error || wallet.error || profiles.error)
    throw new Error("Pemberitahuan transaksi belum dapat diproses.");
  let sent = 0,
    failed = 0;
  for (const profile of profiles.data) {
    const notices = transactionNotices(events.data, wallet.data.state, profile);
    if (!notices.length) continue;
    const subs = await db
      .from("flex_push_subscriptions")
      .select("id,endpoint,p256dh,auth")
      .eq("user_id", profile.user_id);
    if (subs.error) throw new Error("Perangkat anggota belum dapat dimuat.");
    if (!subs.data.length) continue; // The inbox exists regardless of device permission.
    for (const notice of notices) {
      const claim = await db.rpc("flex_claim_transaction_notice", {
        p_event_id: notice.eventId,
        p_user_id: profile.user_id,
      });
      if (claim.error) throw claim.error;
      if (!claim.data) continue;
      let result;
      try {
        result = await deliver(db, subs.data, {
          title: notice.title,
          body: "Ada catatan kas baru di FlexKas. Buka aplikasi untuk melihat detailnya.",
          tag: "flexkas-transaction-" + notice.eventId,
          data: {
            url: "/?page=notifications",
            userId: profile.user_id,
            kind: notice.kind,
          },
        });
      } catch {
        result = { sent: 0, failed: subs.data.length };
      }
      sent += result.sent;
      failed += result.failed;
      const updated = await db
        .from("flex_transaction_deliveries")
        .update({
          status: result.sent > 0 ? "sent" : "failed",
          updated_at: new Date(now).toISOString(),
        })
        .eq("event_id", notice.eventId)
        .eq("user_id", profile.user_id);
      if (updated.error) throw new Error("Status pengiriman belum tersimpan.");
    }
  }
  return { sent, failed };
}
