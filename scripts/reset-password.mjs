import { hashPassword } from "../server/auth/passwords.js";
import { closePool, createPool } from "../server/db/pool.js";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

// Single-member password rotation. The new password is never printed: it is
// written to a 0600 file under .local-data/ so deployment logs stay clean.
const member = process.argv[2];
const KEYS = ["adit", "rainer", "kiandra", "bima", "fakhri"];
if (!KEYS.includes(member)) {
  console.error("Pemakaian: npm run reset:password -- <adit|rainer|kiandra|bima|fakhri>");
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
    throw new Error(`Akun ${member} belum ada. Jalankan npm run setup:accounts dulu.`);
  await pool.query(
    `update public.app_refresh_sessions set revoked_at = now()
      where revoked_at is null
        and user_id = (select id from public.app_users where member_key = $1)`,
    [member],
  );

  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const path = `.local-data/reset-${member}-${stamp}.txt`;
  await mkdir(".local-data", { recursive: true });
  await writeFile(
    path,
    [
      "FlexKas - password baru (rahasia, jangan di-commit atau dibagikan)",
      `Dibuat: ${new Date().toISOString()}`,
      `${member}\t${result.rows[0].login_identifier}\t${password}`,
      "",
    ].join("\n"),
    { mode: 0o600 },
  );
  console.log(`Password ${member} diganti dan semua sesi lamanya dicabut.`);
  console.log(`Password baru ditulis ke ${path} (diabaikan Git, mode 0600).`);
} finally {
  await closePool(pool);
}
