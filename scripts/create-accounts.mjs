import { hashPassword } from "../server/auth/passwords.js";
import { closePool, createPool } from "../server/db/pool.js";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

// One-time account bootstrap for a fresh database.
//
// Safety rules:
// - Never print generated passwords; they only go to a 0600 file outside Git.
// - Never overwrite an existing password. Re-running is a no-op unless
//   --rotate is passed explicitly for a single member.
// - Accounts are created in `password_reset_required` unless the owner is
//   activating them with a generated password right now.
const KEYS = ["adit", "rainer", "kiandra", "bima", "fakhri"];
const args = process.argv.slice(2);
const rotate = args.includes("--rotate");
const requested = args.filter((value) => !value.startsWith("-"));
const members = requested.length ? requested : KEYS;

for (const member of members) {
  if (!KEYS.includes(member)) {
    console.error(`Anggota tidak dikenal: ${member}`);
    process.exit(1);
  }
}
if (rotate && members.length !== 1) {
  console.error("--rotate hanya untuk satu anggota: npm run setup:accounts -- fakhri --rotate");
  process.exit(1);
}

function makePassword() {
  // 24 URL-safe characters, still strong for Argon2id.
  return randomBytes(18).toString("base64url");
}

const pool = createPool();
const generated = [];
const existing = [];
const missing = [];
try {
  for (const member of members) {
    const current = await pool.query(
      `select u.password_hash
         from public.app_users u
        where u.member_key = $1`,
      [member],
    );

    if (current.rows.length && current.rows[0].password_hash && !rotate) {
      existing.push(member);
      continue;
    }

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
         where public.app_users.password_hash is null
       returning login_identifier`,
      [member, hashValue],
    );
    if (!result.rows.length) {
      // Either the member is not seeded by migrations or a password already
      // exists and --rotate was not given: both mean "do not touch".
      missing.push(member);
      continue;
    }
    generated.push({ member, login: result.rows[0].login_identifier, password });
  }

  if (generated.length) {
    const stamp = new Date()
      .toISOString()
      .slice(0, 16)
      .replace(/[:T]/g, "-");
    const path = `.local-data/akun-flexkas-${stamp}.txt`;
    await mkdir(".local-data", { recursive: true });
    await writeFile(
      path,
      [
        "FlexKas - akun tim (rahasia, jangan di-commit atau dibagikan)",
        `Dibuat: ${new Date().toISOString()}`,
        "",
        ...generated.map(
          (entry) => `${entry.member}\t${entry.login}\t${entry.password}`,
        ),
        "",
      ].join("\n"),
      { mode: 0o600 },
    );
    // Deliberately no passwords in stdout: deployment logs are retained.
    console.log(`Akun baru dibuat: ${generated.map((e) => e.member).join(", ")}`);
    console.log(`Password acak ditulis ke ${path} (diabaikan Git, mode 0600).`);
    console.log("Salin lalu hapus file itu setelah dibagikan lewat kanal aman.");
  }
  if (existing.length) {
    console.log(
      `Dilewati (sudah punya password, tidak ditimpa): ${existing.join(", ")}. ` +
        "Gunakan --rotate <anggota> bila memang ingin mengganti.",
    );
  }
  if (missing.length) {
    console.log(`Tidak dapat dibuat: ${missing.join(", ")}. Periksa flex_members.`);
  }
} finally {
  await closePool(pool);
}
