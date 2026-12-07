import { Router } from "express";

export function createHealthRouter({ pool }) {
  const router = Router();

  router.get("/health/live", (_req, res) => res.json({ ok: true }));

  router.get("/health/ready", async (_req, res) => {
    try {
      const result = await pool.query(
        "select current_database() as database, current_user as role, current_setting('server_version') as version",
      );
      return res.json({ ok: true, ...result.rows[0] });
    } catch {
      return res.status(503).json({ ok: false });
    }
  });

  return router;
}