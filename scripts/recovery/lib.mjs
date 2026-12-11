// Phase 1 legacy recovery: source analysis, import planning, and target apply.
// Never returns password hashes. Financial detail is for private local audits.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { canonical, financialSummary, sha256, validateWalletState } from "../migration/lib.js";

export const MEMBER_KEYS = ["adit", "rainer", "kiandra", "bima", "fakhri"];
export const RECOVERY_FILES = [
  "flexkas.sql",
  "flexkas-data-PRIVATE.json",
  "flexkas-kas.json",
  "transaksi.csv",
  "HASIL-VERIFIKASI.txt",
  "CARA-PULIHKAN.txt",
];
export const POLICIES = ["preserve-local", "legacy-uuid"];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const GMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@gmail\.com$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const BCRYPT_RE = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

export function maskEmail(email) {
  const text = String(email ?? "");
  const at = text.indexOf("@");
  return at > 0 ? `${text[0]}***${text.slice(at)}` : "(kosong)";
}

function fail(message) {
  throw new Error(message);
}

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v !== ""));
}

function embeddedWallet(sql) {
  const match = sql.match(/insert into public\.flex_wallet[^;]*?values\s*\(true\s*,\s*'([\s\S]*?)'::jsonb\s*,\s*(\d+)\s*,\s*'([^']+)'\s*,\s*'([0-9a-f-]{36})'\s*\)/i);
  if (!match) return null;
  return { state: JSON.parse(match[1]), revision: Number(match[2]), updated_at: match[3], updated_by: match[4] };
}

function insertCount(sql, table) {
  return (sql.match(new RegExp(`insert into public\\.${table}\\b`, "gi")) ?? []).length;
}

function sqlUuidPairs(sql, table, columns = 1) {
  const pattern = columns === 2
    ? new RegExp(`insert into public\\.${table}[^;]*?values\\s*\\('([0-9a-f-]{36})'\\s*,\\s*'([a-z]+)'`, "gis")
    : new RegExp(`insert into public\\.${table}[^;]*?values\\s*\\('([0-9a-f-]{36})'`, "gis");
  return [...sql.matchAll(pattern)].map((m) => (columns === 2 ? `${m[1]}:${m[2]}` : m[1]));
}

function parseVerification(text) {
  const counts = text.match(/Akun:\s*(\d+);\s*profil:\s*(\d+);\s*transaksi:\s*(\d+);\s*periode iuran:\s*(\d+)/);
  const money = text.match(/Pemasukan:\s*Rp\s*(\d+);\s*pengeluaran:\s*Rp\s*(\d+);\s*saldo:\s*Rp\s*(\d+)/);
  if (!counts || !money) return null;
  return {
    accounts: Number(counts[1]), profiles: Number(counts[2]), transactions: Number(counts[3]), duesPeriods: Number(counts[4]),
    income: money[1], expense: money[2], balance: money[3],
  };
}

export async function loadRecoverySource(dir) {
  const manifestPath = new URL("./source-checksums.json", import.meta.url);
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const files = {};
  for (const name of RECOVERY_FILES) {
    const expected = manifest.files?.[name];
    if (!expected) fail(`manifest checksum tidak punya ${name}`);
    const bytes = await readFile(path.join(dir, name));
    const actual = sha256(bytes);
    if (actual !== expected) fail(`checksum ${name} tidak cocok; file sumber berubah/rusak`);
    files[name] = { sha256: actual, bytes: bytes.length };
  }
  const data = JSON.parse(await readFile(path.join(dir, "flexkas-data-PRIVATE.json"), "utf8"));
  const kas = JSON.parse(await readFile(path.join(dir, "flexkas-kas.json"), "utf8"));
  const csvText = await readFile(path.join(dir, "transaksi.csv"), "utf8");
  const verificationText = await readFile(path.join(dir, "HASIL-VERIFIKASI.txt"), "utf8");
  const recoveryGuide = await readFile(path.join(dir, "CARA-PULIHKAN.txt"), "utf8");
  const sql = await readFile(path.join(dir, "flexkas.sql"), "utf8");
  return { files, data, kas, csvText, verificationText, recoveryGuide, sql };
}

export function buildIdentities(data) {
  const problems = [];
  const members = new Map((data.members ?? []).map((m) => [m.member_key, m]));
  const accounts = new Map((data.accounts ?? []).map((a) => [a.id, a]));
  const profiles = new Map((data.profiles ?? []).map((p) => [p.user_id, p]));
  const rows = [];
  for (const key of MEMBER_KEYS) {
    const member = members.get(key);
    if (!member) { problems.push(`member ${key} tidak ada`); continue; }
    const profile = [...profiles.values()].find((p) => p.member_key === key);
    if (!profile) { problems.push(`profil ${key} tidak ada`); continue; }
    const account = accounts.get(profile.user_id);
    if (!account) { problems.push(`akun ${key} tidak ada`); continue; }
    if (!UUID_RE.test(profile.user_id)) problems.push(`UUID ${key} tidak valid`);
    if (profile.member_key !== member.member_key) problems.push(`profil ${key} member_key tidak cocok`);
    const login = String(member.login_email ?? "").trim().toLowerCase();
    const legacyEmail = String(account.email ?? "").trim().toLowerCase();
    if (!login.includes("@")) problems.push(`login_identifier ${key} tidak valid`);
    const recovery = legacyEmail && legacyEmail !== login && GMAIL_RE.test(legacyEmail) ? legacyEmail : null;
    const passwordKind = BCRYPT_RE.test(String(account.password_hash ?? "")) ? "bcrypt" : "unknown";
    if (passwordKind !== "bcrypt") problems.push(`hash ${key} bukan bcrypt legacy yang dikenal`);
    if (typeof account.enabled !== "boolean") problems.push(`status enabled ${key} tidak valid`);
    rows.push({
      member_key: key,
      source_user_id: profile.user_id,
      login_identifier: login,
      recovery_email: recovery,
      legacy_email: legacyEmail,
      access_role: member.access_role,
      display_name: member.display_name,
      display_role: member.display_role,
      enabled: account.enabled !== false,
      email_verified: account.email_verified === true,
      password_kind: passwordKind,
      created_at: profile.created_at,
      mapping_status: account.enabled === false ? "disabled" : "password_reset_required",
    });
  }
  if (rows.length !== 5) problems.push(`identitas lengkap harus 5, ditemukan ${rows.length}`);
  if (rows.filter((r) => r.access_role === "admin").length !== 1 || rows.find((r) => r.access_role === "admin")?.member_key !== "fakhri") {
    problems.push("admin harus tepat fakhri");
  }
  for (const field of ["source_user_id", "login_identifier", "recovery_email"]) {
    const values = rows.map((r) => r[field]).filter(Boolean);
    if (new Set(values).size !== values.length) problems.push(`${field} ganda`);
  }
  return { rows, problems };
}

function compareCsv(wallet, csvText) {
  const problems = [];
  const rows = parseCsv(csvText.trim());
  const header = rows.shift() ?? [];
  const expectedHeader = ["id", "date", "type", "title", "amount", "category", "note", "memberId", "duesPeriod"];
  if (JSON.stringify(header) !== JSON.stringify(expectedHeader)) problems.push("header transaksi.csv tidak sesuai");
  const byId = new Map(rows.map((cells) => {
    const row = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
    return [row.id, row];
  }));
  for (const tx of wallet.state.transactions) {
    const row = byId.get(tx.id);
    if (!row) { problems.push(`transaksi ${tx.id} tidak ada di CSV`); continue; }
    const expected = {
      date: tx.date, type: tx.type, title: tx.title, amount: String(tx.amount),
      category: tx.category, note: tx.note ?? "", memberId: tx.memberId ?? "", duesPeriod: tx.duesPeriod ?? "",
    };
    for (const [key, value] of Object.entries(expected)) {
      if (row[key] !== value) problems.push(`CSV ${tx.id} field ${key} berbeda`);
    }
    byId.delete(tx.id);
  }
  if (byId.size) problems.push(`CSV punya ${byId.size} transaksi ekstra`);
  return problems;
}

function compareSql(src) {
  const { sql, data } = src;
  const problems = [];
  const wallet = data.wallet?.[0];
  const embedded = embeddedWallet(sql);
  if (!embedded) problems.push("wallet tidak dapat dibaca dari flexkas.sql");
  else {
    if (canonical(embedded.state) !== canonical(wallet.state)) problems.push("state wallet SQL berbeda dari JSON");
    if (String(embedded.revision) !== String(wallet.revision)) problems.push("revision wallet SQL berbeda");
    if (embedded.updated_at !== wallet.updated_at) problems.push("updated_at wallet SQL berbeda");
    if (embedded.updated_by !== wallet.updated_by) problems.push("updated_by wallet SQL berbeda");
  }
  const counts = {
    flex_members: insertCount(sql, "flex_members"),
    flex_accounts: insertCount(sql, "flex_accounts"),
    flex_profiles: insertCount(sql, "flex_profiles"),
    flex_reminder_deliveries: insertCount(sql, "flex_reminder_deliveries"),
    flex_push_test_limits: insertCount(sql, "flex_push_test_limits"),
  };
  const expectedCounts = {
    flex_members: data.members?.length, flex_accounts: data.accounts?.length, flex_profiles: data.profiles?.length,
    flex_reminder_deliveries: data.reminders?.length, flex_push_test_limits: data.tests?.length,
  };
  for (const [table, count] of Object.entries(counts)) {
    if (count !== expectedCounts[table]) problems.push(`jumlah ${table} di SQL (${count}) beda dari JSON (${expectedCounts[table]})`);
  }
  const sqlAccounts = sqlUuidPairs(sql, "flex_accounts").sort();
  const jsonAccounts = (data.accounts ?? []).map((a) => a.id).sort();
  if (JSON.stringify(sqlAccounts) !== JSON.stringify(jsonAccounts)) problems.push("UUID akun SQL berbeda dari JSON");
  const sqlProfiles = sqlUuidPairs(sql, "flex_profiles", 2).sort();
  const jsonProfiles = (data.profiles ?? []).map((p) => `${p.user_id}:${p.member_key}`).sort();
  if (JSON.stringify(sqlProfiles) !== JSON.stringify(jsonProfiles)) problems.push("mapping profil SQL berbeda dari JSON");
  return problems;
}

export function validateSource(src) {
  const { data, kas, verificationText, recoveryGuide } = src;
  const problems = [], warnings = [];
  const wallet = data.wallet?.[0];
  if (!wallet) problems.push("wallet sumber tidak ada");
  if ((data.wallet ?? []).length !== 1) problems.push("wallet harus satu baris");
  if (!Date.parse(data.exported_at)) problems.push("exported_at tidak valid");
  if (wallet) {
    problems.push(...validateWalletState(wallet.state));
    if (!Number.isInteger(wallet.revision) || wallet.revision < 0) problems.push("revision wallet tidak valid");
    if (!TS_RE.test(wallet.updated_at)) problems.push("updated_at wallet tidak valid");
    problems.push(...compareCsv(wallet, src.csvText));
  }
  const identities = buildIdentities(data);
  problems.push(...identities.problems);
  if ((data.members ?? []).length !== 5) problems.push("jumlah member bukan 5");
  if ((data.accounts ?? []).length !== 5) problems.push("jumlah akun bukan 5");
  if ((data.profiles ?? []).length !== 5) problems.push("jumlah profil bukan 5");
  if ((data.events ?? []).length) problems.push("event transaksi sumber tidak didukung importer ini");
  if ((data.deliveries ?? []).length) problems.push("delivery transaksi sumber tidak didukung importer ini");
  if ((data.subscriptions ?? []).length) problems.push("push subscription sumber tidak didukung importer ini");
  const identityIds = new Set(identities.rows.map((r) => r.source_user_id));
  for (const row of data.reminders ?? []) {
    if (!identityIds.has(row.user_id)) problems.push(`reminder user_id ${row.user_id} tidak dikenal`);
    if (!["processing", "sent", "failed"].includes(row.status)) problems.push(`status reminder tidak valid: ${row.status}`);
    if (!DATE_RE.test(row.day_jakarta)) problems.push(`day_jakarta tidak valid: ${row.day_jakarta}`);
    if (!TS_RE.test(row.updated_at)) problems.push(`updated_at reminder tidak valid`);
  }
  for (const row of data.tests ?? []) {
    if (!identityIds.has(row.user_id)) problems.push(`test limit user_id ${row.user_id} tidak dikenal`);
    if (!TS_RE.test(row.last_test_at)) problems.push("last_test_at tidak valid");
  }
  if ((data.reminders ?? []).length !== 75) warnings.push(`jumlah reminder ${(data.reminders ?? []).length}, bukan 75`);
  if ((data.tests ?? []).length !== 5) warnings.push(`jumlah push test limit ${(data.tests ?? []).length}, bukan 5`);

  if (!wallet) return { problems, warnings, summary: null };
  const financial = financialSummary(wallet.state);
  const expected = parseVerification(verificationText);
  if (!expected) problems.push("HASIL-VERIFIKASI.txt tidak dapat dibaca");
  else {
    const actual = {
      accounts: data.accounts?.length, profiles: data.profiles?.length, transactions: financial.transactionCount,
      duesPeriods: wallet.state.duesPeriods?.length, income: financial.totalIncome,
      expense: financial.totalExpense, balance: financial.closingBalance,
    };
    for (const key of Object.keys(expected)) if (String(expected[key]) !== String(actual[key])) {
      problems.push(`HASIL-VERIFIKASI ${key}: dokumen=${expected[key]} sumber=${actual[key]}`);
    }
  }
  const guideReminders = src.recoveryGuide.match(/(\d+)\s+catatan pengiriman pengingat/);
  const guideTests = src.recoveryGuide.match(/(\d+)\s+catatan pembatasan tes push/);
  if (guideReminders && Number(guideReminders[1]) !== (data.reminders ?? []).length) problems.push("jumlah reminder beda dari CARA-PULIHKAN");
  if (guideTests && Number(guideTests[1]) !== (data.tests ?? []).length) problems.push("jumlah push test limit beda dari CARA-PULIHKAN");

  const kasWallet = kas.wallet?.[0];
  if (!kasWallet) problems.push("wallet flexkas-kas.json tidak ada");
  else {
    if (canonical(kasWallet.state) !== canonical(wallet.state)) problems.push("state flexkas-kas.json berbeda dari flexkas-data-PRIVATE.json");
    if (String(kasWallet.revision) !== String(wallet.revision)) problems.push("revision flexkas-kas.json berbeda");
    if (kasWallet.updated_at !== wallet.updated_at) problems.push("updated_at flexkas-kas.json berbeda");
  }
  const roster = (rows) => (rows ?? []).map((m) => ({ member_key: m.member_key, display_name: m.display_name, display_role: m.display_role, access_role: m.access_role }))
    .sort((a, b) => a.member_key.localeCompare(b.member_key));
  if (canonical(roster(kas.members)) !== canonical(roster(data.members))) problems.push("roster flexkas-kas.json berbeda");
  problems.push(...compareSql(src));

  const summary = {
    exported_at: data.exported_at,
    files: src.files,
    counts: {
      members: data.members?.length ?? 0, accounts: data.accounts?.length ?? 0, profiles: data.profiles?.length ?? 0,
      wallet: data.wallet?.length ?? 0, transactions: financial.transactionCount, duesPeriods: wallet.state.duesPeriods?.length ?? 0,
      reminders: data.reminders?.length ?? 0, pushTestLimits: data.tests?.length ?? 0,
      events: data.events?.length ?? 0, deliveries: data.deliveries?.length ?? 0, subscriptions: data.subscriptions?.length ?? 0,
      incomeTransactions: financial.incomeCount, expenseTransactions: financial.expenseCount,
    },
    wallet: { revision: String(wallet.revision), updated_at: wallet.updated_at, updated_by: wallet.updated_by },
    financial,
    identities: identities.rows.map((r) => ({
      member_key: r.member_key, source_user_id: r.source_user_id, login_identifier: r.login_identifier,
      recovery_email: r.recovery_email ? maskEmail(r.recovery_email) : null,
      recovery_email_set: Boolean(r.recovery_email), access_role: r.access_role,
      mapping_status: r.mapping_status, password_kind: r.password_kind,
    })),
    verification: parseVerification(verificationText),
  };
  return { problems, warnings, summary };
}

function sameTimestamp(a, b) {
  return a == null && b == null ? true : a != null && b != null && new Date(a).toISOString() === new Date(b).toISOString();
}

function conflict(conflicts, table, key, reason) {
  conflicts.push({ table, key, reason });
}

export function planImport(src, target, options = {}) {
  const policy = options.policy ?? "preserve-local";
  const replaceWallet = Boolean(options.replaceWallet);
  if (!POLICIES.includes(policy)) fail(`policy tidak dikenal: ${policy}`);
  const source = validateSource(src);
  if (source.problems.length) fail(`Sumber tidak valid: ${source.problems.join("; ")}`);
  const wallet = src.data.wallet[0];
  const identities = buildIdentities(src.data).rows;
  const conflicts = [], warnings = [];
  const actions = {
    membersVerified: 0, usersCreated: 0, usersPreservedLocal: 0, usersResetRequired: 0, usersMappedToLocalUuid: 0,
    identityMapCreated: 0, identityMapPreserved: 0, walletReplaced: 0, walletSkippedIdentical: 0,
    remindersInserted: 0, remindersSkipped: 0, testLimitsInserted: 0, testLimitsSkipped: 0,
  };

  const targetMembers = new Map((target.members ?? []).map((m) => [m.member_key, m]));
  for (const member of src.data.members ?? []) {
    const current = targetMembers.get(member.member_key);
    if (!current) { conflict(conflicts, "flex_members", member.member_key, "member target belum ada"); continue; }
    const fields = ["display_name", "login_email", "display_role", "access_role"]
      .filter((f) => canonical(current[f] ?? null) !== canonical(member[f] ?? null));
    if (fields.length) conflict(conflicts, "flex_members", member.member_key, `field target beda: ${fields.join(",")}`);
    else actions.membersVerified += 1;
  }

  const usersById = new Map((target.users ?? []).map((u) => [u.id, u]));
  const usersByMember = new Map((target.users ?? []).map((u) => [u.member_key, u]));
  const usersByLogin = new Map((target.users ?? []).map((u) => [String(u.login_identifier).toLowerCase(), u]));
  const mappedIds = new Set();
  const userRows = [];
  for (const row of identities) {
    mappedIds.add(row.source_user_id);
    const byId = usersById.get(row.source_user_id);
    const byMember = usersByMember.get(row.member_key);
    let targetId = row.source_user_id;
    if (byId && byId.member_key !== row.member_key) {
      conflict(conflicts, "app_users", row.member_key, "UUID sumber sudah terikat member lain di target");
      continue;
    }
    if (byMember && byMember.id !== row.source_user_id) {
      if (policy === "legacy-uuid") conflict(conflicts, "app_users", row.member_key, "member sudah punya UUID lokal berbeda");
      else { targetId = byMember.id; actions.usersMappedToLocalUuid += 1; }
    }
    const loginOwner = usersByLogin.get(row.login_identifier);
    if (loginOwner && loginOwner.id !== targetId) {
      conflict(conflicts, "app_users", row.member_key, "login_identifier sudah dipakai akun target lain");
    }
    const existing = usersById.get(targetId) ?? null;
    if (existing) {
      if (existing.member_key !== row.member_key) conflict(conflicts, "app_users", row.member_key, "UUID target terikat member lain");
      else if (String(existing.login_identifier).toLowerCase() !== row.login_identifier) conflict(conflicts, "app_users", row.member_key, "login_identifier target berbeda dari source");
      else if (existing.has_password) actions.usersPreservedLocal += 1;
      else actions.usersResetRequired += 1;
    } else {
      actions.usersCreated += 1;
    }
    userRows.push({
      source_user_id: row.source_user_id, target_user_id: targetId, member_key: row.member_key,
      login_identifier: row.login_identifier, recovery_email: row.recovery_email,
      access_role: row.access_role, existing: Boolean(existing), has_password: Boolean(existing?.has_password),
      status: row.enabled ? "password_reset_required" : "disabled", mapping_status: row.mapping_status,
    });
  }

  const mapBySource = new Map((target.identityMap ?? []).map((r) => [r.source_user_id, r]));
  const mapByTarget = new Map((target.identityMap ?? []).map((r) => [r.target_user_id, r]));
  for (const row of userRows) {
    const current = mapBySource.get(row.source_user_id);
    if (current && current.target_user_id !== row.target_user_id) {
      conflict(conflicts, "migration_identity_map", row.member_key, "source sudah dipetakan ke target UUID lain");
      continue;
    }
    const targetOwner = mapByTarget.get(row.target_user_id);
    if (targetOwner && targetOwner.source_user_id !== row.source_user_id) {
      conflict(conflicts, "migration_identity_map", row.member_key, "target UUID sudah dipetakan dari source lain");
      continue;
    }
    if (current) actions.identityMapPreserved += 1;
    else actions.identityMapCreated += 1;
  }
  if (userRows.length !== 5) conflict(conflicts, "app_users", "-", `mapping user lengkap harus 5, didapat ${userRows.length}`);

  let walletPlan = null;
  if (!target.wallet) conflict(conflicts, "flex_wallet", "singleton", "wallet target tidak ada; jalankan migration dulu");
  else {
    const identical = canonical(target.wallet.state) === canonical(wallet.state)
      && String(target.wallet.revision) === String(wallet.revision)
      && sameTimestamp(target.wallet.updated_at, wallet.updated_at);
    if (identical) actions.walletSkippedIdentical += 1;
    else if (!replaceWallet) conflict(conflicts, "flex_wallet", "singleton", "wallet target berbeda; butuh --replace-wallet eksplisit");
    else {
      walletPlan = { replace: true, revision: wallet.revision, updated_at: wallet.updated_at, state: wallet.state };
      actions.walletReplaced += 1;
      if ((target.wallet.state?.transactions ?? []).length > 0) warnings.push("wallet lokal berisi transaksi; akan diganti karena --replace-wallet");
    }
  }

  {
    const currentByKey = new Map((target.reminders ?? []).map((r) => [`${r.user_id}|${r.period_id}|${r.day_jakarta}`, r]));
    for (const row of src.data.reminders ?? []) {
      const targetId = userRows.find((u) => u.source_user_id === row.user_id)?.target_user_id;
      if (!targetId) { conflict(conflicts, "flex_reminder_deliveries", row.user_id, "user_id tidak ada di mapping"); continue; }
      const current = currentByKey.get(`${targetId}|${row.period_id}|${row.day_jakarta}`);
      if (!current) actions.remindersInserted += 1;
      else if (current.status === row.status && sameTimestamp(current.updated_at, row.updated_at)) actions.remindersSkipped += 1;
      else conflict(conflicts, "flex_reminder_deliveries", `${targetId}|${row.period_id}|${row.day_jakarta}`, "record target dengan kunci sama berbeda isi");
    }
  }
  {
    const currentByKey = new Map((target.testLimits ?? []).map((r) => [r.user_id, r]));
    for (const row of src.data.tests ?? []) {
      const targetId = userRows.find((u) => u.source_user_id === row.user_id)?.target_user_id;
      if (!targetId) { conflict(conflicts, "flex_push_test_limits", row.user_id, "user_id tidak ada di mapping"); continue; }
      const current = currentByKey.get(targetId);
      if (!current) actions.testLimitsInserted += 1;
      else if (sameTimestamp(current.last_test_at, row.last_test_at)) actions.testLimitsSkipped += 1;
      else conflict(conflicts, "flex_push_test_limits", targetId, "record target dengan kunci sama berbeda isi");
    }
  }
  for (const table of ["flex_push_subscriptions", "flex_transaction_events", "flex_transaction_deliveries"]) {
    const rows = table === "flex_push_subscriptions" ? src.data.subscriptions : table === "flex_transaction_events" ? src.data.events : src.data.deliveries;
    if ((rows ?? []).length) conflict(conflicts, table, "-", "sumber berisi data yang belum didukung importer ini");
  }

  return { policy, replaceWallet, conflicts, warnings, actions, users: userRows, wallet: walletPlan, source: source.summary };
}

export async function readTarget(client) {
  const q = async (sql) => (await client.query(sql)).rows;
  return {
    members: await q("select member_key, display_name, login_email, display_role, access_role from public.flex_members order by member_key"),
    users: await q("select id, member_key, login_identifier, recovery_email, password_hash is not null as has_password, status, password_reset_required from public.app_users order by member_key"),
    wallet: (await q("select singleton, state, revision, updated_at, updated_by from public.flex_wallet where singleton"))[0] ?? null,
    reminders: await q("select user_id, period_id, day_jakarta, status, updated_at from public.flex_reminder_deliveries"),
    testLimits: await q("select user_id, last_test_at from public.flex_push_test_limits"),
    subscriptions: await q("select id, user_id, endpoint from public.flex_push_subscriptions"),
    events: await q("select id, wallet_revision, kind from public.flex_transaction_events"),
    deliveries: await q("select event_id, user_id, status from public.flex_transaction_deliveries"),
    identityMap: await q("select source_user_id, target_user_id, member_key, mapping_status from public.migration_identity_map"),
  };
}

export async function applyPlan(client, src, plan) {
  if (plan.conflicts.length) fail(`Import ABORT: ${JSON.stringify(plan.conflicts)}`);
  for (const row of plan.users) {
    if (row.existing) continue;
    await client.query(
      `insert into public.app_users(id, member_key, login_identifier, recovery_email, password_hash, password_reset_required, status)
       values ($1,$2,$3,$4,NULL,true,$5)`,
      [row.target_user_id, row.member_key, row.login_identifier, row.recovery_email, row.status],
    );
  }
  for (const row of plan.users) {
    await client.query(
      `insert into public.migration_identity_map(source_user_id, target_user_id, member_key, mapping_status)
       values ($1,$2,$3,$4) on conflict (source_user_id) do nothing`,
      [row.source_user_id, row.target_user_id, row.member_key, row.has_password ? "existing_local_preserved" : row.mapping_status],
    );
  }
  if (plan.wallet?.replace) {
    const updatedBy = plan.users.find((u) => u.source_user_id === src.data.wallet[0].updated_by)?.target_user_id ?? null;
    await client.query("alter table public.flex_wallet disable trigger flex_wallet_transaction_events");
    await client.query(
      `update public.flex_wallet set state=$1::jsonb, revision=$2, updated_at=$3, updated_by=$4 where singleton`,
      [JSON.stringify(plan.wallet.state), plan.wallet.revision, plan.wallet.updated_at, updatedBy],
    );
    await client.query("alter table public.flex_wallet enable trigger flex_wallet_transaction_events");
  }
  const targetIdFor = (sourceId) => plan.users.find((u) => u.source_user_id === sourceId)?.target_user_id;
  for (const row of src.data.reminders ?? []) {
    const targetId = targetIdFor(row.user_id);
    if (!targetId) fail(`reminder user_id ${row.user_id} tidak ada di mapping`);
    await client.query(
      `insert into public.flex_reminder_deliveries(user_id, period_id, day_jakarta, status, updated_at)
       values ($1,$2,$3,$4,$5) on conflict (user_id, period_id, day_jakarta) do nothing`,
      [targetId, row.period_id, row.day_jakarta, row.status, row.updated_at],
    );
  }
  for (const row of src.data.tests ?? []) {
    const targetId = targetIdFor(row.user_id);
    if (!targetId) fail(`test limit user_id ${row.user_id} tidak ada di mapping`);
    await client.query(
      `insert into public.flex_push_test_limits(user_id, last_test_at) values ($1,$2) on conflict (user_id) do nothing`,
      [targetId, row.last_test_at],
    );
  }
  return verifyApplied(client, src, plan);
}

export async function verifyApplied(client, src, plan) {
  const target = await readTarget(client);
  const wallet = src.data.wallet[0];
  const problems = [];
  if (!target.wallet) problems.push("wallet target hilang");
  else {
    if (canonical(target.wallet.state) !== canonical(wallet.state)) problems.push("state wallet target tidak identik dengan sumber");
    if (String(target.wallet.revision) !== String(wallet.revision)) problems.push("revision wallet target berbeda");
    if (!sameTimestamp(target.wallet.updated_at, wallet.updated_at)) problems.push("updated_at wallet target berbeda");
  }
  const sourceFinancial = financialSummary(wallet.state);
  const targetFinancial = target.wallet ? financialSummary(target.wallet.state) : null;
  for (const key of ["openingBalance", "totalIncome", "totalExpense", "closingBalance", "transactionCount", "incomeCount", "expenseCount"]) {
    if (targetFinancial && String(targetFinancial[key]) !== String(sourceFinancial[key])) problems.push(`saldo target ${key} berbeda`);
  }
  const usersById = new Map(target.users.map((u) => [u.id, u]));
  for (const row of plan.users) {
    const user = usersById.get(row.target_user_id);
    if (!user) { problems.push(`user target ${row.member_key} hilang`); continue; }
    if (user.member_key !== row.member_key) problems.push(`user target ${row.member_key} member_key salah`);
    if (user.login_identifier !== row.login_identifier) problems.push(`user target ${row.member_key} login berbeda`);
  }
  const reminderKeys = new Set(target.reminders.map((r) => `${r.user_id}|${r.period_id}|${r.day_jakarta}`));
  for (const row of src.data.reminders ?? []) {
    const targetId = plan.users.find((u) => u.source_user_id === row.user_id)?.target_user_id;
    if (!reminderKeys.has(`${targetId}|${row.period_id}|${row.day_jakarta}`)) problems.push(`reminder ${row.period_id}/${row.day_jakarta} tidak ada di target`);
  }
  const testIds = new Set(target.testLimits.map((r) => r.user_id));
  for (const row of src.data.tests ?? []) {
    const targetId = plan.users.find((u) => u.source_user_id === row.user_id)?.target_user_id;
    if (!testIds.has(targetId)) problems.push(`push test limit ${targetId} tidak ada di target`);
  }
  if (target.identityMap.length < plan.users.length) problems.push("migration_identity_map tidak lengkap");
  if (problems.length) fail(`Validasi target gagal: ${problems.join("; ")}`);
  return {
    status: "PASS",
    users: target.users.length,
    identityMap: target.identityMap.length,
    walletRevision: String(target.wallet.revision),
    transactions: targetFinancial.transactionCount,
    duesPeriods: target.wallet.state.duesPeriods?.length ?? 0,
    reminders: (src.data.reminders ?? []).length,
    pushTestLimits: (src.data.tests ?? []).length,
    income: targetFinancial.totalIncome,
    expense: targetFinancial.totalExpense,
    balance: targetFinancial.closingBalance,
  };
}

export function sanitizedSummary(result) {
  return JSON.parse(JSON.stringify(result).replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgresql://***"));
}
