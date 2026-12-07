import { Router } from "express";
import { requireAdmin } from "../http.js";
import { authorizedCron } from "../push.js";
import { processReminders } from "../services/push.js";
import {
  requireReminderAdmin,
  reminderRequest,
  sendTestReminder,
} from "../services/notifications.js";
import { processTransactionNotices } from "../services/transaction-notifications.js";

export function createReminderRouter({ repo }) {
  const router = Router();

  router.post("/reminders/send", async (req, res) => {
    const profile = requireAdmin(req);
    requireReminderAdmin(profile);
    const options = reminderRequest(req.body);
    return res.json(await processReminders(repo, options));
  });

  router.post("/reminders/test", async (req, res) => {
    const profile = requireAdmin(req);
    const { memberKey } = reminderRequest(req.body);
    return res.json(await sendTestReminder(repo, profile, memberKey));
  });

  router.post("/reminders", async (req, res) => {
    const profile = requireAdmin(req);
    requireReminderAdmin(profile);
    return res.json(await processReminders(repo, reminderRequest(req.body)));
  });

  // Scheduler entry point. Vercel cron uses GET; internal jobs can use POST.
  router.get("/internal/jobs/reminders", async (req, res) => {
    if (!authorizedCron(req.headers.authorization))
      return res.status(401).json({ error: "Jadwal tidak terverifikasi." });
    const reminders = await processReminders(repo);
    await processTransactionNotices(repo);
    return res.json(reminders);
  });

  router.post("/transaction-notifications/process", async (req, res) => {
    requireAdmin(req);
    return res.json(await processTransactionNotices(repo));
  });

  router.post("/transaction-notifications", async (req, res) => {
    requireAdmin(req);
    return res.json(await processTransactionNotices(repo));
  });

  return router;
}