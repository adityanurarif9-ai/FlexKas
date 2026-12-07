import { closePool, createPool } from "../server/db/pool.js";

// Usage: node --env-file=.env.local scripts/link-recovery-emails.mjs adit=nama@gmail.com [...]
const pairs = process.argv.slice(2).map((value) => {
  const index = value.indexOf("=");
  if (index < 1) throw new Error(`Argumen tidak valid: ${value}`);
  return [value.slice(0, index), value.slice(index + 1)];
});
if (!pairs.length) {
  console.error(
    "Pemakaian: node --env-file=.env.local scripts/link-recovery-emails.mjs adit=nama@gmail.com [rainer=...]",
  );
  process.exit(1);
}

const pool = createPool();
try {
  for (const [member, email] of pairs) {
    const normalized = email.trim().toLowerCase();
    if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@gmail\.com$/.test(normalized))
      throw new Error(`Gmail tidak valid untuk ${member}.`);
    const result = await pool.query(
      `update public.app_users set recovery_email = $2, updated_at = now()
        where member_key = $1
        returning login_identifier`,
      [member, normalized],
    );
    if (!result.rows.length) throw new Error(`Akun ${member} belum ada.`);
    console.log(`${member}: Gmail pemulihan terhubung.`);
  }
} finally {
  await closePool(pool);
}