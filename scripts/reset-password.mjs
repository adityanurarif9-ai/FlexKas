import { hashPassword } from "../server/auth/passwords.js";
import { closePool, createPool } from "../server/db/pool.js";
import { randomBytes } from "node:crypto";

const member = process.argv[2];
const KEYS = ["adit", "rainer", "kiandra", "bima", "fakhri"];
if (!KEYS.includes(member)) {
  console.error("Pemakaian: node --env-file=.env.local scripts/reset-password.mjs <adit|rainer|kiandra|bima|fakhri>");
  process.exit(1);
}

const password = randomBytes(18).toString("base64url");
const pool = createPool();
try {
  const hashValue = await hashPassword(password);
  const result = await pool.query(
    `update public.app_users
        set password_hash = $2,
            password_reset_required = false,
            status = 'active',
            updated_at = now()
      where member_key = $1
      returning login_identifier`,
    [member, hashValue],
  );
  if (!result.rows.length)
    throw new Error(`Akun ${member} belum ada. Jalankan scripts/create-accounts.mjs dulu.`);
  await pool.query(
    `update public.app_refresh_sessions set revoked_at = now()
      where revoked_at is null
        and user_id = (select id from public.app_users where member_key = $1)`,
    [member],
  );
  console.log(`Password baru untuk ${member} (${result.rows[0].login_identifier}):`);
  console.log(password);
  console.log("Simpan sekarang; password tidak ditampilkan lagi.");
} finally {
  await closePool(pool);
}