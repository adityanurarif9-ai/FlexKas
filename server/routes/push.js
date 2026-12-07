import { Router } from "express";
import { requireAdmin, requireProfile } from "../http.js";
import { allowedEndpoint } from "../push.js";
import { ACCOUNT_KEYS } from "../../src/account-policy.js";

function subscriptionBody(body) {
  const endpoint = String(body?.endpoint ?? "").trim();
  const p256dh = String(body?.p256dh ?? "").trim();
  const auth = String(body?.auth ?? "").trim();
  if (!allowedEndpoint(endpoint))
    throw Object.assign(new Error("Perangkat tidak didukung."), { status: 400 });
  if (!/^[A-Za-z0-9_-]{40,200}$/.test(p256dh))
    throw Object.assign(new Error("Kunci perangkat tidak valid."), { status: 400 });
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(auth))
    throw Object.assign(new Error("Token perangkat tidak valid."), { status: 400 });
  return { endpoint, p256dh, auth };
}

export function createPushRouter({ repo }) {
  const router = Router();

  router.post("/push/subscriptions", async (req, res) => {
    const profile = requireProfile(req);
    const subscription = subscriptionBody(req.body);
    const id = await repo.upsertPushSubscription(profile.user_id, subscription);
    return res.json({ ok: true, id });
  });

  router.delete("/push/subscriptions", async (req, res) => {
    const profile = requireProfile(req);
    const endpoint = String(req.body?.endpoint ?? req.query?.endpoint ?? "").trim();
    if (!endpoint)
      return res.status(400).json({ error: "Perangkat tidak valid." });
    await repo.deletePushSubscriptionByEndpoint(profile.user_id, endpoint);
    return res.json({ ok: true });
  });

  // Legacy alias kept until the frontend fully moves off /api/push-test.
  router.post("/push-test", async (req, res) => {
    const profile = requireAdmin(req);
    const memberKey = String(req.body?.memberKey ?? profile.member_key);
    if (!ACCOUNT_KEYS.includes(memberKey))
      return res.status(400).json({ error: "Akun tujuan tidak valid." });
    const { sendTestReminder } = await import("../services/notifications.js");
    return res.json(await sendTestReminder(repo, profile, memberKey));
  });

  return router;
}
