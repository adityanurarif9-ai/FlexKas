// Owner-only: preserve Auth UUID, password and team permissions when linking Gmail.
import { createClient } from "@supabase/supabase-js";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, relative } from "node:path";
import { ACCOUNT_KEYS, LOGIN_DOMAIN } from "../src/account-policy.js";
import { recoveryEmail } from "../src/recovery.js";
const path = resolve(process.argv[2] || ".local-data/recovery-emails.json");
if (relative(resolve(".local-data"), path).startsWith(".."))
  throw new Error("Simpan pemetaan privat di .local-data.");
const mapping = JSON.parse(await readFile(path, "utf8"));
const entries = Object.entries(mapping).map(([member, email]) => {
  if (!ACCOUNT_KEYS.includes(member)) throw new Error("Anggota tidak dikenal.");
  return [member, recoveryEmail(email)];
});
if (
  !entries.length ||
  new Set(entries.map(([, email]) => email)).size !== entries.length
)
  throw new Error("Gmail harus unik untuk setiap anggota.");
const url = process.env.SUPABASE_URL,
  key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (new URL(url).hostname !== "fogheiyuilwfjiebdxqn.supabase.co" || !key)
  throw new Error("Konfigurasi harus untuk proyek FlexKas.");
const db = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const plan = [];
for (const [member, email] of entries) {
  const profile = await db
    .from("flex_profiles")
    .select("user_id")
    .eq("member_key", member)
    .single();
  if (profile.error) throw profile.error;
  const account = await db.auth.admin.getUserById(profile.data.user_id);
  if (account.error) throw account.error;
  const oldEmail = account.data.user.email;
  if (oldEmail !== member + "@" + LOGIN_DOMAIN && oldEmail !== email)
    throw new Error("Email akun sudah berubah. Periksa sebelum menimpa.");
  plan.push({ member, id: profile.data.user_id, oldEmail, email });
}
await mkdir(".local-data", { recursive: true });
await writeFile(
  resolve(".local-data", `recovery-email-backup-${Date.now()}.json`),
  JSON.stringify(plan, null, 2),
  { flag: "wx", mode: 0o600 },
);
for (const row of plan) {
  if (row.oldEmail !== row.email) {
    const { error } = await db.auth.admin.updateUserById(row.id, {
      email: row.email,
      email_confirm: true,
    });
    if (error)
      throw new Error(
        "Pemetaan " + row.member + " belum berhasil: " + error.code,
      );
  }
  const verified = await db.auth.admin.getUserById(row.id);
  if (verified.error || verified.data.user.email !== row.email)
    throw new Error("Verifikasi gagal: " + row.member);
  console.log(row.member + ": Gmail terhubung; UUID dan hak akses tetap.");
}
