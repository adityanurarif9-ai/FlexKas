import { Router } from "express";
import { validatePassword, loginEmail } from "../../src/account-policy.js";
import { hashPassword, verifyPassword } from "../auth/passwords.js";
import { RateLimiter } from "../auth/rate-limit.js";
import { SESSION_TTL_DAYS } from "../db/users.js";
import { requireProfile } from "../http.js";

const DUMMY_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$enZ7YBgEYNaGw4Msx9G2Cg$YXCVQygj1fagnXumvVgwGpyFroZkQYKXA13iAwuk7iI";

export function createAuthRouter(deps) {
  const {
    pool,
    findUserByLogin,
    findUserByRecoveryEmail,
    findUserById,
    markLogin,
    updatePassword,
    createSession,
    rotateSession,
    revokeSession,
    revokeUserSessions,
    createResetToken,
    readResetToken,
    consumeResetToken,
    recordAudit,
    deliverRecovery,
    cookieOptions,
    publicProfile,
  } = deps;

  const router = Router();
  const loginLimiter = new RateLimiter({ windowMs: 10 * 60 * 1000, max: 10 });
  const recoveryLimiter = new RateLimiter({ windowMs: 30 * 60 * 1000, max: 5 });
  const changeLimiter = new RateLimiter({ windowMs: 10 * 60 * 1000, max: 10 });

  function limited(res, result) {
    res.setHeader("Retry-After", String(result.retryAfter));
    return res
      .status(429)
      .json({ error: "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi." });
  }

  function setSession(res, token) {
    res.setHeader("Set-Cookie", deps.sessionCookie(token, cookieOptions));
  }

  router.post("/login", async (req, res) => {
    const loginValue = String(req.body?.login ?? "").trim();
    const password = String(req.body?.password ?? "");
    const limit = loginLimiter.check(`${req.ip}|${loginValue.toLowerCase()}`);
    if (!limit.ok) return limited(res, limit);
    if (!loginValue || !password)
      return res.status(400).json({ error: "Isi nama akun dan password." });

    let identifier;
    try {
      identifier = loginEmail(loginValue);
    } catch {
      // Unknown aliases still take the dummy-verify path below.
      identifier = loginValue.toLowerCase();
    }

    const user = await findUserByLogin(pool, identifier);
    const ok = await verifyPassword(user?.password_hash || DUMMY_HASH, password);
    if (!user || !user.password_hash || !ok)
      return res.status(401).json({ error: "Nama akun atau password belum benar." });
    if (!["active", "password_reset_required"].includes(user.status))
      return res
        .status(403)
        .json({ error: "Akun ini dinonaktifkan. Hubungi pengelola." });

    loginLimiter.reset(`${req.ip}|${loginValue.toLowerCase()}`);
    await markLogin(pool, user.user_id);
    const token = await createSession(pool, user.user_id, SESSION_TTL_DAYS);
    setSession(res, token);
    await recordAudit(pool, user.user_id, "auth.login", {}).catch(() => {});
    return res.json({ profile: publicProfile(user), password_reset_required: user.password_reset_required });
  });

  router.get("/me", async (req, res) => {
    const profile = requireProfile(req);
    return res.json({ profile: publicProfile(profile) });
  });

  router.post("/refresh", async (req, res) => {
    const profile = requireProfile(req);
    const token = await rotateSession(
      pool,
      req.sessionToken,
      profile.user_id,
      SESSION_TTL_DAYS,
    );
    if (!token)
      return res.status(401).json({ error: "Sesi berakhir. Masuk kembali." });
    setSession(res, token);
    return res.json({ profile: publicProfile(profile) });
  });

  router.post("/logout", async (req, res) => {
    await revokeSession(pool, req.sessionToken);
    res.setHeader("Set-Cookie", deps.clearedSessionCookie(cookieOptions));
    return res.json({ ok: true });
  });

  router.post("/change-password", async (req, res) => {
    const profile = requireProfile(req);
    const limit = changeLimiter.check(`${req.ip}|${profile.user_id}`);
    if (!limit.ok) return limited(res, limit);

    const current = String(req.body?.current ?? "");
    const password = String(req.body?.password ?? "");
    const confirmation = String(req.body?.confirmation ?? "");
    try {
      validatePassword(password, confirmation);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    if (password === current)
      return res.status(400).json({ error: "Gunakan password baru yang berbeda." });

    const user = await findUserById(pool, profile.user_id);
    if (!user || !(await verifyPassword(user.password_hash, current)))
      return res.status(401).json({ error: "Password lama belum benar." });

    await updatePassword(pool, profile.user_id, await hashPassword(password));
    await revokeUserSessions(pool, profile.user_id, req.sessionToken);
    await recordAudit(pool, profile.user_id, "auth.password_changed", {}).catch(
      () => {},
    );
    return res.json({ ok: true });
  });

  router.post("/recovery/request", async (req, res) => {
    const value = String(req.body?.login ?? req.body?.email ?? "").trim();
    const limit = recoveryLimiter.check(`${req.ip}|${value.toLowerCase()}`);
    if (!limit.ok) return limited(res, limit);

    // Always answer generically so account existence cannot be probed.
    try {
      const email = value.toLowerCase();
      const user =
        (await findUserByLogin(pool, email)) ||
        (await findUserByRecoveryEmail(pool, email));
      if (user) {
        const token = await createResetToken(pool, user.user_id, 30);
        await deliverRecovery({ user, token }).catch(() => {});
        await recordAudit(pool, user.user_id, "auth.recovery_requested", {}).catch(
          () => {},
        );
      }
    } catch {
      // Swallow lookup failures; the response must stay generic.
    }
    return res.json({
      ok: true,
      message:
        "Jika akun terdaftar, tautan pemulihan akan dikirim ke Gmail yang terhubung.",
    });
  });

  router.post("/recovery/verify", async (req, res) => {
    const token = String(req.body?.token ?? "");
    if (!token)
      return res
        .status(400)
        .json({ error: "Tautan pemulihan tidak lengkap. Minta tautan baru." });
    const row = await readResetToken(pool, token);
    if (!row)
      return res
        .status(410)
        .json({ error: "Tautan sudah kedaluwarsa atau tidak berlaku. Minta tautan baru." });
    return res.json({ ok: true });
  });

  router.post("/recovery/complete", async (req, res) => {
    const token = String(req.body?.token ?? "");
    const password = String(req.body?.password ?? "");
    const confirmation = String(req.body?.confirmation ?? "");
    try {
      validatePassword(password, confirmation);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    const userId = await consumeResetToken(pool, token);
    if (!userId)
      return res
        .status(410)
        .json({ error: "Tautan sudah kedaluwarsa atau tidak berlaku. Minta tautan baru." });

    await updatePassword(pool, userId, await hashPassword(password));
    await revokeUserSessions(pool, userId);
    await recordAudit(pool, userId, "auth.recovery_completed", {}).catch(() => {});
    return res.json({ ok: true });
  });

  return router;
}