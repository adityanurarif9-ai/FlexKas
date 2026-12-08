import express from "express";
import { createPool } from "./db/pool.js";
import { createNotificationRepo } from "./db/notifications-repo.js";
import * as users from "./db/users.js";
import { verifyPassword } from "./auth/passwords.js";
import { cookies, loadSession } from "./auth/middleware.js";
import {
  clearedSessionCookie,
  sessionCookie,
} from "./auth/session.js";
import { publicProfile } from "./http.js";
import { createAuthRouter } from "./routes/auth.js";
import { createWalletRouter } from "./routes/wallet.js";
import { createPushRouter } from "./routes/push.js";
import { createNotificationRouter } from "./routes/notifications.js";
import { createReminderRouter } from "./routes/reminders.js";
import { createHealthRouter } from "./routes/health.js";

const DEFAULT_ORIGINS = [
  "https://flexkas.flexbox.web.id",
  "http://127.0.0.1:5194",
  "http://localhost:5194",
];

function allowedOrigins(env) {
  return new Set(
    String(env.APP_ORIGINS || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
      .concat(DEFAULT_ORIGINS),
  );
}

export function createRecoveryDelivery({ env = process.env } = {}) {
  const origin = String(env.APP_ORIGIN || "https://flexkas.flexbox.web.id").replace(/\/$/, "");
  const endpoint = String(env.RECOVERY_DELIVERY_URL || "").trim();
  const debugLinks = String(env.RECOVERY_DEBUG_LINKS || "").toLowerCase() === "true";

  return async function deliverRecovery({ user, token }) {
    const link = `${origin}/reset-password.html#token=${encodeURIComponent(token)}`;
    if (endpoint) {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: user.recovery_email,
          subject: "Pemulihan password FlexKas",
          text: `Buka tautan ini untuk membuat password baru (berlaku 30 menit): ${link}`,
          link,
        }),
      });
      if (!response.ok) throw new Error("Pengiriman email pemulihan gagal.");
      return;
    }
    if (debugLinks) {
      console.log(`[recovery] ${user.member_key}: ${link}`);
      return;
    }
    console.warn(
      "[recovery] RECOVERY_DELIVERY_URL belum diset; email pemulihan tidak dikirim.",
    );
  };
}

export function createApp({ env = process.env, pool = createPool(env) } = {}) {
  const app = express();
  const origins = allowedOrigins(env);
  const cookieOptions = { secure: String(env.NODE_ENV || "").toLowerCase() === "production" };
  const repo = createNotificationRepo(pool);

  app.disable("x-powered-by");
  // Production chain is browser -> Coolify/Traefik -> nginx -> Express (2 proxies).
  // TRUST_PROXY lets an operator widen/narrow without code changes.
  const trustProxy = Number(env.TRUST_PROXY ?? "2");
  app.set("trust proxy", Number.isFinite(trustProxy) && trustProxy >= 0 ? trustProxy : 2);
  app.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    next();
  });
  app.use((req, res, next) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (!origin) return next();
    const hostOrigin = `${req.protocol}://${req.get("host")}`;
    if (origins.has(origin) || origin === hostOrigin) return next();
    return res.status(403).json({ error: "Permintaan dari asal yang tidak dikenal." });
  });
  app.use(express.json({ limit: "3mb" }));
  app.use(cookies);
  app.use(
    loadSession({ pool, sessionUser: users.sessionUser }),
  );

  app.use(
    "/api/auth",
    createAuthRouter({
      pool,
      findUserByLogin: users.findUserByLogin,
      findUserByRecoveryEmail: users.findUserByRecoveryEmail,
      findUserById: users.findUserById,
      markLogin: users.markLogin,
      updatePassword: users.updatePassword,
      createSession: users.createSession,
      rotateSession: users.rotateSession,
      revokeSession: users.revokeSession,
      revokeUserSessions: users.revokeUserSessions,
      createResetToken: users.createResetToken,
      readResetToken: users.readResetToken,
      consumeResetToken: users.consumeResetToken,
      recordAudit: users.recordAudit,
      deliverRecovery: createRecoveryDelivery({ env }),
      sessionCookie,
      clearedSessionCookie,
      cookieOptions,
      publicProfile,
    }),
  );
  app.use("/api", createWalletRouter({ pool }));
  app.use("/api", createPushRouter({ pool, repo }));
  app.use("/api", createNotificationRouter({ repo }));
  app.use("/api", createReminderRouter({ repo }));
  app.use("/api", createHealthRouter({ pool }));

  app.use((req, res) => res.status(404).json({ error: "Alamat tidak ditemukan." }));

  app.use((error, _req, res, _next) => {
    const status = Number(error.status) || 500;
    if (status >= 500) console.error("API error:", error.message);
    res.status(status).json({
      error:
        status < 500
          ? error.message || "Permintaan belum berhasil."
          : "Layanan belum berhasil. Coba lagi nanti.",
    });
  });

  app.locals.pool = pool;
  app.locals.repo = repo;
  return app;
}
