import { createHash, randomBytes } from "node:crypto";

export const SESSION_COOKIE = "flexkas_session";
export const SESSION_TTL_DAYS = 30;

export function newToken() {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

const PROFILE_COLUMNS = `
  u.id as user_id,
  m.member_key,
  m.display_name,
  m.display_role,
  m.access_role,
  u.login_identifier as login_email,
  u.recovery_email,
  u.status,
  u.password_reset_required
`;

export async function findUserByLogin(pool, loginIdentifier) {
  const result = await pool.query(
    `select ${PROFILE_COLUMNS}, u.password_hash
       from public.app_users u
       join public.flex_members m using (member_key)
      where u.login_identifier = $1`,
    [loginIdentifier],
  );
  return result.rows[0] || null;
}

export async function findUserByRecoveryEmail(pool, email) {
  const result = await pool.query(
    `select ${PROFILE_COLUMNS}, u.password_hash
       from public.app_users u
       join public.flex_members m using (member_key)
      where u.recovery_email = $1`,
    [email],
  );
  return result.rows[0] || null;
}

export async function findUserById(pool, userId) {
  const result = await pool.query(
    `select ${PROFILE_COLUMNS}
       from public.app_users u
       join public.flex_members m using (member_key)
      where u.id = $1`,
    [userId],
  );
  return result.rows[0] || null;
}

export async function markLogin(pool, userId) {
  await pool.query(
    `update public.app_users
        set last_login_at = now(),
            status = case when status = 'password_reset_required' then 'active' else status end,
            updated_at = now()
      where id = $1`,
    [userId],
  );
}

export async function updatePassword(pool, userId, passwordHash) {
  await pool.query(
    `update public.app_users
        set password_hash = $2,
            password_reset_required = false,
            status = case when status in ('password_reset_required', 'locked') then 'active' else status end,
            updated_at = now()
      where id = $1`,
    [userId, passwordHash],
  );
}

export async function createSession(pool, userId, ttlDays = SESSION_TTL_DAYS) {
  const token = newToken();
  await pool.query(
    `insert into public.app_refresh_sessions(user_id, token_hash, expires_at)
     values ($1, $2, now() + ($3 || ' days')::interval)`,
    [userId, hashToken(token), String(ttlDays)],
  );
  return token;
}

export async function rotateSession(pool, token, userId, ttlDays = SESSION_TTL_DAYS) {
  const next = newToken();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const revoked = await client.query(
      `update public.app_refresh_sessions
          set revoked_at = now()
        where token_hash = $1 and revoked_at is null and expires_at > now()
        returning id`,
      [hashToken(token)],
    );
    if (!revoked.rowCount) {
      await client.query("ROLLBACK");
      return null;
    }
    const created = await client.query(
      `insert into public.app_refresh_sessions(user_id, token_hash, expires_at, replaced_by_id)
       values ($1, $2, now() + ($3 || ' days')::interval, $4)
       returning id`,
      [userId, hashToken(next), String(ttlDays), revoked.rows[0].id],
    );
    await client.query(
      `update public.app_refresh_sessions set last_used_at = now() where id = $1`,
      [created.rows[0].id],
    );
    await client.query("COMMIT");
    return next;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function sessionUser(pool, token) {
  if (!token) return null;
  const result = await pool.query(
    `update public.app_refresh_sessions s
        set last_used_at = now()
      where s.token_hash = $1
        and s.revoked_at is null
        and s.expires_at > now()
      returning s.user_id`,
    [hashToken(token)],
  );
  if (!result.rowCount) return null;
  const user = await findUserById(pool, result.rows[0].user_id);
  if (!user || !["active", "password_reset_required"].includes(user.status)) {
    return null;
  }
  return user;
}

export async function revokeSession(pool, token) {
  if (!token) return;
  await pool.query(
    `update public.app_refresh_sessions
        set revoked_at = now()
      where token_hash = $1 and revoked_at is null`,
    [hashToken(token)],
  );
}

export async function revokeUserSessions(pool, userId, keepToken = null) {
  const keep = keepToken ? hashToken(keepToken) : "";
  await pool.query(
    `update public.app_refresh_sessions
        set revoked_at = now()
      where user_id = $1 and revoked_at is null and token_hash <> $2`,
    [userId, keep],
  );
}

export async function createResetToken(pool, userId, ttlMinutes = 30) {
  const token = newToken();
  await pool.query(
    `insert into public.app_password_reset_tokens(user_id, token_hash, expires_at)
     values ($1, $2, now() + ($3 || ' minutes')::interval)`,
    [userId, hashToken(token), String(ttlMinutes)],
  );
  return token;
}

export async function readResetToken(pool, token) {
  const result = await pool.query(
    `select id, user_id
       from public.app_password_reset_tokens
      where token_hash = $1 and used_at is null and expires_at > now()`,
    [hashToken(token)],
  );
  return result.rows[0] || null;
}

export async function consumeResetToken(pool, token) {
  const result = await pool.query(
    `update public.app_password_reset_tokens
        set used_at = now()
      where token_hash = $1 and used_at is null and expires_at > now()
      returning user_id`,
    [hashToken(token)],
  );
  return result.rows[0]?.user_id || null;
}

export async function recordAudit(pool, userId, eventType, metadata = {}) {
  await pool.query(
    `insert into public.audit_events(user_id, event_type, metadata)
     values ($1, $2, $3::jsonb)`,
    [userId, eventType, JSON.stringify(metadata)],
  );
}