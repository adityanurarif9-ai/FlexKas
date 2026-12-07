import { hashPassword } from "../server/auth/passwords.js";
import { closePool, createPool } from "../server/db/pool.js";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

const KEYS = ["adit", "rainer", "kiandra", "bima", "fakhri"];
const requested = process.argv.slice(2).filter((value) => !value.startsWith("-"));
const members = requested.length ? requested : KEYS;

for (const member of members) {
  if (!KEYS.includes(member)) {
    console.error(`Anggota tidak dikenal: ${member}`);
    process.exit(1);
  }
}

function makePassword() {
  // 24 URL-safe characters, still strong for Argon2id.
  return randomBytes(18).toString("base64url");
}

const pool = createPool();
const generated = [];
try {
  for (const member of members) {
    const password = makePassword();
    const hashValue = await hashPassword(password);
    const result = await pool.query(
      `insert into public.app_users(member_key, login_identifier, password_hash, status, password_reset_required)
       select m.member_key, m.login_email, $2, 'active', false
         from public.flex_members m
        where m.member_key = $1
       on conflict (member_key) do update
         set password_hash = excluded.password_hash,
             password_reset_required = false,
             status = 'active',
             updated_at = now()
       returning login_identifier`,
      [member, hashValue],
    );
    if (!result.rows.length) throw new Error(`Anggota ${member} belum ada di flex_members.`);
    generated.push({ member, login: result.rows[0].login_identifier, password });
  }

  const stamp = new Date()
    .toISOString()
    .slice(0, 16)
    .replace(/[:T]/g, "-");
  const path = `.local-data/akun-flexkas-${stamp}.txt`;
  await mkdir(".local-data", { recursive: true });
  await writeFile(
    path,
    [
      "FlexKas — akun tim (rahasia, jangan di-commit atau dibagikan)",
      `Dibuat: ${new Date().toISOString()}`,
      "",
      ...generated.map(
        (entry) => `${entry.member}\t${entry.login}\t${entry.password}`,
      ),
      "",
    ].join("\n"),
    { mode: 0o600 },
  );
  console.log(`Akun siap: ${generated.map((e) => e.member).join(", ")}`);
  console.log(`Password ditulis ke ${path} (diabaikan Git).`);
} finally {
  await closePool(pool);
}