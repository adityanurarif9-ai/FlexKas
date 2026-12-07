import { Router } from "express";
import { requireProfile } from "../http.js";
import { listNotifications } from "../services/notifications.js";

export function createNotificationRouter({ repo }) {
  const router = Router();

  router.get("/notifications", async (req, res) => {
    const profile = requireProfile(req);
    return res.json(await listNotifications(repo, profile));
  });

  return router;
}