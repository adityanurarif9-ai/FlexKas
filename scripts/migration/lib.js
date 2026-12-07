// Phase 3 migration core: pure planning + summary logic shared by
// export-source.mjs, import-target.mjs, and tests/migration.mjs.
// No secret handling here; financial totals stay in returned objects for
// private local use only (never write them into committed reports).

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const SOURCE_TABLES = [
  { name: "flex_members", file: "flex_members.jsonl", orderBy: ["member_key"] },
  { name: "flex_profiles", file: "flex_profiles.jsonl", orderBy: ["member_key"] },
  { name: "auth_users", file: "auth_users.json", orderBy: ["id"] },
  { name: "flex_wallet", file: "flex_wallet.json", orderBy: ["singleton"] },
  { name: "flex_push_subscriptions", file: "flex_push_subscriptions.jsonl", orderBy: ["id"] },
  { name: "flex_reminder_deliveries", file: "flex_reminder_deliveries.jsonl", orderBy: ["user_id", "period_id", "day_jakarta"] },
  { name: "flex_push_test_limits", file: "flex_push_test_limits.jsonl", orderBy: ["user_id"] },
  { name: "flex_transaction_events", file: "flex_transaction_events.jsonl", orderBy: ["id"] },
  { name: "flex_transaction_deliveries", file: "flex_transaction_deliveries.jsonl", orderBy: ["event_id", "user_id"] },
];

export const MEMBER_KEYS = ["adit", "rainer", "kiandra", "bima", "fakhri"];

export function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

// Deterministic JSON: object keys sorted recursively, array order preserved.
export function canonical(value) {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function sortRows(rows, keys) {
  return [...rows].sort((a, b) => {
    for (const key of keys) {
      const av = String(a?.[key] ?? ""), bv = String(b?.[key] ?? "");
      if (av < bv) return -1;
      if (av > bv) return 1;
    }
    return 0;
  });
}

function bigintAmount(value) {
  const text = String(value ?? "").trim();
  if (!/^[0-9]+$/.test(text)) return null;
  return BigInt(text);
}

function isValidDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(text ?? ""))) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

// Independent financial recomputation from wallet state. BigInt only.
export function financialSummary(state) {
  const problems = [];
  const opening = bigintAmount(state?.openingBalance ?? "0");
  if (opening === null) problems.push("openingBalance bukan integer >= 0");
  let income = 0n, expense = 0n;
  const seen = new Set(), duplicates = new Set();
  const byMonth = {}, byYear = {}, byCategory = {};
  let minDate = null, maxDate = null, incomeCount = 0, expenseCount = 0;
  const duesByMemberPeriod = {};
  const weeklyDues = bigintAmount(state?.weeklyDues) ?? 0n;

  for (const tx of state?.transactions ?? []) {
    if (seen.has(tx.id)) duplicates.add(tx.id);
    seen.add(tx.id);
    const amount = bigintAmount(tx.amount);
    if (amount === null || amount <= 0n) problems.push(`nominal tidak valid pada transaksi ${tx.id}`);
    if (!isValidDate(tx.date)) problems.push(`tanggal tidak valid pada transaksi ${tx.id}`);
    if (tx.type === "income") { income += amount ?? 0n; incomeCount += 1; }
    else if (tx.type === "expense") { expense += amount ?? 0n; expenseCount += 1; }
    else problems.push(`tipe tidak dikenal pada transaksi ${tx.id}`);
    if (isValidDate(tx.date)) {
      if (!minDate || tx.date < minDate) minDate = tx.date;
      if (!maxDate || tx.date > maxDate) maxDate = tx.date;
      byMonth[tx.date.slice(0, 7)] = (byMonth[tx.date.slice(0, 7)] ?? 0) + 1;
      byYear[tx.date.slice(0, 4)] = (byYear[tx.date.slice(0, 4)] ?? 0) + 1;
    }
    if (tx.category) byCategory[tx.category] = (byCategory[tx.category] ?? 0) + 1;
    if (tx.type === "income" && tx.category === "Iuran" && tx.memberId && tx.duesPeriod) {
      const key = `${tx.memberId}::${tx.duesPeriod}`;
      const slot = (duesByMemberPeriod[key] ??= { memberId: tx.memberId, duesPeriod: tx.duesPeriod, payments: 0, total: 0n });
      slot.payments += 1;
      slot.total += amount ?? 0n;
    }
  }

  const dues = { allocations: 0, installmentAllocations: 0, paidInFull: 0, partial: 0, overpaid: 0, byMember: {} };
  for (const slot of Object.values(duesByMemberPeriod)) {
    dues.allocations += 1;
    if (slot.payments > 1) dues.installmentAllocations += 1;
    if (weeklyDues > 0n) {
      if (slot.total === weeklyDues) dues.paidInFull += 1;
      else if (slot.total < weeklyDues) dues.partial += 1;
      else dues.overpaid += 1;
    }
    const member = (dues.byMember[slot.memberId] ??= { periods: 0, payments: 0, total: 0n });
    member.periods += 1;
    member.payments += slot.payments;
    member.total += slot.total;
  }
  for (const member of Object.values(dues.byMember)) member.total = member.total.toString();

  return {
    openingBalance: (opening ?? 0n).toString(),
    totalIncome: income.toString(),
    totalExpense: expense.toString(),
    closingBalance: ((opening ?? 0n) + income - expense).toString(),
    transactionCount: (state?.transactions ?? []).length,
    incomeCount,
    expenseCount,
    duplicateTransactionIds: [...duplicates].sort(),
    minDate,
    maxDate,
    byMonth,
    byYear,
    byCategory,
    dues,
    problems,
  };
}

export function validateWalletState(state) {
  const problems = financialSummary(state).problems;
  const names = (state?.members ?? []).map((m) => String(m?.name ?? "").trim().toLowerCase()).sort();
  if (JSON.stringify(names) !== JSON.stringify(["adit", "bima", "fakhri", "kiandra", "rainer"])) {
    problems.push("members harus tepat lima anggota tetap");
  }
  const memberIds = (state?.members ?? []).map((m) => m?.id);
  if (new Set(memberIds).size !== 5) problems.push("id member state tidak unik / tidak lima");
  const periods = (state?.duesPeriods ?? []).map((p) => p?.id);
  if (!periods.length || new Set(periods).size !== periods.length) problems.push("duesPeriods kosong atau berulang");
  if (state?.duesFrequency !== "weekly") problems.push("duesFrequency harus weekly");
  const periodSet = new Set(periods), memberSet = new Set(memberIds);
  for (const tx of state?.transactions ?? []) {
    if (tx.type === "income" && tx.category === "Iuran" && (!memberSet.has(tx.memberId) || !periodSet.has(tx.duesPeriod))) {
      problems.push(`alokasi iuran tidak valid pada transaksi ${tx.id}`);
    }
  }
  const summary = financialSummary(state);
  if (BigInt(summary.closingBalance) < 0n) problems.push("saldo closing negatif");
  return problems;
}

// sourceUserId -> { member_key, login_identifier, mapping_status } from profiles+members+auth.
export function buildMapping(data) {
  const problems = [], warnings = [];
  const members = new Map((data.flex_members ?? []).map((m) => [m.member_key, m]));
  const authById = new Map((data.auth_users ?? []).map((u) => [u.id, u]));
  const rows = [];
  const seenMembers = new Set(), seenUsers = new Set();

  for (const profile of data.flex_profiles ?? []) {
    const member = members.get(profile.member_key);
    if (!member) { problems.push(`profile member_key tidak dikenal: ${profile.member_key}`); continue; }
    if (seenMembers.has(profile.member_key)) problems.push(`member_key ganda di profiles: ${profile.member_key}`);
    if (seenUsers.has(profile.user_id)) problems.push(`user_id ganda di profiles: ${profile.user_id}`);
    seenMembers.add(profile.member_key); seenUsers.add(profile.user_id);
    const auth = authById.get(profile.user_id);
    if (!auth) { problems.push(`auth user tidak ada untuk member ${profile.member_key}`); continue; }
    const login = String(member.login_email ?? "").trim().toLowerCase();
    const authEmail = String(auth.email ?? "").trim().toLowerCase();
    if (authEmail && login && authEmail !== login) {
      problems.push(`email auth tidak sama dengan login_email member ${profile.member_key}`);
    }
    const disabled = Boolean(auth.disabled_at || auth.banned_until);
    if (!auth.email_confirmed_at) warnings.push(`email member ${profile.member_key} belum confirmed di source`);
    rows.push({
      source_user_id: profile.user_id,
      target_user_id: profile.user_id,
      member_key: profile.member_key,
      login_identifier: login,
      disabled,
      mapping_status: disabled ? "disabled" : "password_reset_required",
    });
  }
  for (const key of MEMBER_KEYS) {
    if (!seenMembers.has(key)) problems.push(`member ${key} tidak punya profile`);
  }
  const admins = rows.filter((r) => r.member_key === "fakhri").length;
  if (admins !== 1) problems.push("mapping admin fakhri harus tepat satu");
  return { rows, problems, warnings };
}

function countBy(rows, key) {
  const out = {};
  for (const row of rows) out[row[key]] = (out[row[key]] ?? 0) + 1;
  return out;
}

export function summarizeExport(data) {
  const wallet = (data.flex_wallet ?? [])[0] ?? null;
  const mapping = buildMapping(data);
  const bySourceUser = new Map(mapping.rows.map((r) => [r.source_user_id, r.member_key]));
  const perMember = (rows) => countBy(rows.map((r) => ({ member_key: bySourceUser.get(r.user_id) ?? "(unmapped)" })), "member_key");
  return {
    tables: Object.fromEntries(SOURCE_TABLES.map((t) => [t.name, (data[t.name] ?? []).length])),
    members: (data.flex_members ?? []).length,
    memberKeys: (data.flex_members ?? []).map((m) => m.member_key).sort(),
    admins: (data.flex_members ?? []).filter((m) => m.access_role === "admin").map((m) => m.member_key),
    profiles: (data.flex_profiles ?? []).length,
    mappingProblems: mapping.problems,
    mappingWarnings: mapping.warnings,
    walletRows: (data.flex_wallet ?? []).length,
    walletRevision: wallet ? String(wallet.revision) : null,
    walletProblems: wallet ? validateWalletState(wallet.state) : ["wallet source tidak ada"],
    financial: wallet ? financialSummary(wallet.state) : null,
    duesPeriods: wallet ? (wallet.state?.duesPeriods ?? []).length : 0,
    reminderByStatus: countBy(data.flex_reminder_deliveries ?? [], "status"),
    deliveryByStatus: countBy(data.flex_transaction_deliveries ?? [], "status"),
    eventKinds: countBy(data.flex_transaction_events ?? [], "kind"),
    subsPerMember: perMember(data.flex_push_subscriptions ?? []),
    pushTestLimits: (data.flex_push_test_limits ?? []).length,
  };
}

export function summarizeTargetShape(target) {
  const wallet = target.wallet ?? null;
  const memberKeyOf = new Map((target.users ?? []).map((u) => [u.id, u.member_key]));
  const perMember = (rows) => countBy(rows.map((r) => ({ member_key: memberKeyOf.get(r.user_id) ?? "(unmapped)" })), "member_key");
  return {
    tables: {
      flex_members: (target.members ?? []).length,
      flex_profiles: (target.users ?? []).length,
      auth_users: (target.users ?? []).length,
      flex_wallet: wallet ? 1 : 0,
      flex_push_subscriptions: (target.subscriptions ?? []).length,
      flex_reminder_deliveries: (target.reminders ?? []).length,
      flex_push_test_limits: (target.testLimits ?? []).length,
      flex_transaction_events: (target.events ?? []).length,
      flex_transaction_deliveries: (target.deliveries ?? []).length,
    },
    members: (target.members ?? []).length,
    memberKeys: (target.members ?? []).map((m) => m.member_key).sort(),
    admins: (target.members ?? []).filter((m) => m.access_role === "admin").map((m) => m.member_key),
    profiles: (target.users ?? []).length,
    mappingProblems: [],
    mappingWarnings: [],
    walletRows: wallet ? 1 : 0,
    walletRevision: wallet ? String(wallet.revision) : null,
    walletProblems: wallet ? validateWalletState(wallet.state) : ["wallet target tidak ada"],
    financial: wallet ? financialSummary(wallet.state) : null,
    duesPeriods: wallet ? (wallet.state?.duesPeriods ?? []).length : 0,
    reminderByStatus: countBy(target.reminders ?? [], "status"),
    deliveryByStatus: countBy(target.deliveries ?? [], "status"),
    eventKinds: countBy(target.events ?? [], "kind"),
    subsPerMember: perMember(target.subscriptions ?? []),
    pushTestLimits: (target.testLimits ?? []).length,
  };
}

function diffInto(out, label, source, target) {
  if (canonical(source) !== canonical(target)) out.push({ path: label, source, target });
}

export function compareSummaries(source, target) {
  const discrepancies = [];
  for (const t of SOURCE_TABLES.map((x) => x.name)) {
    diffInto(discrepancies, `tables.${t}`, source.tables[t] ?? 0, target.tables[t] ?? 0);
  }
  diffInto(discrepancies, "memberKeys", source.memberKeys, target.memberKeys);
  diffInto(discrepancies, "admins", source.admins, target.admins);
  diffInto(discrepancies, "walletRevision", source.walletRevision, target.walletRevision);
  diffInto(discrepancies, "duesPeriods", source.duesPeriods, target.duesPeriods);
  diffInto(discrepancies, "reminderByStatus", source.reminderByStatus, target.reminderByStatus);
  diffInto(discrepancies, "deliveryByStatus", source.deliveryByStatus, target.deliveryByStatus);
  diffInto(discrepancies, "eventKinds", source.eventKinds, target.eventKinds);
  diffInto(discrepancies, "subsPerMember", source.subsPerMember, target.subsPerMember);
  if (source.financial && target.financial) {
    for (const key of ["openingBalance", "totalIncome", "totalExpense", "closingBalance", "transactionCount", "incomeCount", "expenseCount", "minDate", "maxDate", "byMonth", "byYear", "byCategory"]) {
      diffInto(discrepancies, `financial.${key}`, source.financial[key], target.financial[key]);
    }
    diffInto(discrepancies, "financial.duplicateTransactionIds", source.financial.duplicateTransactionIds, target.financial.duplicateTransactionIds);
    diffInto(discrepancies, "financial.dues.paidInFull", source.financial.dues.paidInFull, target.financial.dues.paidInFull);
    diffInto(discrepancies, "financial.dues.partial", source.financial.dues.partial, target.financial.dues.partial);
    diffInto(discrepancies, "financial.dues.overpaid", source.financial.dues.overpaid, target.financial.dues.overpaid);
    diffInto(discrepancies, "financial.dues.allocations", source.financial.dues.allocations, target.financial.dues.allocations);
  } else {
    discrepancies.push({ path: "financial", source: source.financial ? "ada" : "tidak ada", target: target.financial ? "ada" : "tidak ada" });
  }
  return discrepancies;
}

export async function loadExport(dir) {
  const manifest = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8"));
  if (manifest.formatVersion !== 1) throw new Error(`formatVersion manifest tidak dikenal: ${manifest.formatVersion}`);
  const data = {};
  for (const table of SOURCE_TABLES) {
    const meta = manifest.tables?.[table.name];
    if (!meta) throw new Error(`manifest tidak punya tabel ${table.name}`);
    const text = await readFile(path.join(dir, table.file), "utf8");
    if (sha256(text) !== meta.sha256) throw new Error(`checksum ${table.name} tidak cocok (file berubah/rusak)`);
    const rows = table.file.endsWith(".jsonl")
      ? text.split("\n").filter(Boolean).map((line) => JSON.parse(line))
      : JSON.parse(text);
    if (!Array.isArray(rows)) throw new Error(`${table.name} harus array`);
    if (rows.length !== meta.rows) throw new Error(`jumlah baris ${table.name} beda dari manifest`);
    data[table.name] = rows;
  }
  return { manifest, data };
}

const ts = (v) => (v == null ? null : new Date(v).toISOString());
const normField = (key, v) => (key.endsWith("_at") ? ts(v) : canonical(v ?? null));
const samePayload = (a, b, keys) => keys.every((k) => canonEqual(normField(k, a?.[k]), normField(k, b?.[k])));
const canonEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Pure import plan against a target snapshot. Conflicts abort; nothing is
// overwritten. Existing local users with a password hash are preserved.
export function planImport(data, target) {
  const conflicts = [], warnings = [];
  const mapping = buildMapping(data);
  conflicts.push(...mapping.problems.map((p) => ({ table: "identity_mapping", key: "-", reason: p })));
  warnings.push(...mapping.warnings);
  const actions = { usersCreated: 0, usersPreservedLocal: 0, usersResetRequired: 0, walletReplaced: 0, walletSkippedIdentical: 0, subscriptionsInserted: 0, subscriptionsSkipped: 0, remindersInserted: 0, remindersSkipped: 0, testLimitsInserted: 0, testLimitsSkipped: 0, eventsInserted: 0, eventsSkipped: 0, deliveriesInserted: 0, deliveriesSkipped: 0, membersSkippedIdentical: 0 };

  const targetMembers = new Map((target.members ?? []).map((m) => [m.member_key, m]));
  for (const member of data.flex_members ?? []) {
    const current = targetMembers.get(member.member_key);
    if (!current) { conflicts.push({ table: "flex_members", key: member.member_key, reason: "member belum ada di target; jalankan migration SQL dulu" }); continue; }
    const fields = ["display_name", "login_email", "display_role", "access_role"].filter((f) => canonical(current[f] ?? null) !== canonical(member[f] ?? null));
    if (fields.length) conflicts.push({ table: "flex_members", key: member.member_key, reason: `field target beda: ${fields.join(",")}` });
    else actions.membersSkippedIdentical += 1;
  }

  const usersById = new Map((target.users ?? []).map((u) => [u.id, u]));
  const usersByMember = new Map((target.users ?? []).map((u) => [u.member_key, u]));
  const mappedIds = new Set();
  for (const row of mapping.rows) {
    mappedIds.add(row.source_user_id);
    const byId = usersById.get(row.target_user_id);
    const byMember = usersByMember.get(row.member_key);
    if (byMember && byMember.id !== row.target_user_id) {
      conflicts.push({ table: "app_users", key: row.member_key, reason: "member sudah punya UUID target berbeda" });
    }
    if (byId) {
      if (byId.member_key !== row.member_key) conflicts.push({ table: "app_users", key: row.member_key, reason: "UUID target terikat member lain" });
      else if (String(byId.login_identifier).toLowerCase() !== row.login_identifier) conflicts.push({ table: "app_users", key: row.member_key, reason: "login_identifier target beda dari source" });
      else if (byId.has_password) actions.usersPreservedLocal += 1;
      else actions.usersResetRequired += 1;
    } else {
      actions.usersCreated += 1;
    }
  }

  const sourceWallet = (data.flex_wallet ?? [])[0] ?? null;
  if (!sourceWallet) conflicts.push({ table: "flex_wallet", key: "singleton", reason: "wallet source kosong" });
  else if (!target.wallet) conflicts.push({ table: "flex_wallet", key: "singleton", reason: "wallet target tidak ada" });
  else {
    const identical = canonical(target.wallet.state) === canonical(sourceWallet.state)
      && String(target.wallet.revision) === String(sourceWallet.revision)
      && ts(target.wallet.updated_at) === ts(sourceWallet.updated_at);
    const pristine = String(target.wallet.revision) === "0" && (target.wallet.state?.transactions ?? []).length === 0;
    if (identical) actions.walletSkippedIdentical += 1;
    else if (pristine) actions.walletReplaced += 1;
    else conflicts.push({ table: "flex_wallet", key: "singleton", reason: "wallet target diverged (bukan seed kosong, bukan identik dengan source)" });
    if (sourceWallet.updated_by && !mappedIds.has(sourceWallet.updated_by)) {
      warnings.push("flex_wallet.updated_by source tidak ada di mapping; target diisi NULL");
    }
  }

  const subsByEndpoint = new Map((target.subscriptions ?? []).map((s) => [s.endpoint, s]));
  for (const sub of data.flex_push_subscriptions ?? []) {
    if (!mappedIds.has(sub.user_id)) { conflicts.push({ table: "flex_push_subscriptions", key: sub.id, reason: "user_id subscription tidak ada di mapping" }); continue; }
    const current = subsByEndpoint.get(sub.endpoint);
    if (!current) actions.subscriptionsInserted += 1;
    else if (current.user_id === sub.user_id && current.p256dh === sub.p256dh && current.auth === sub.auth && current.id === sub.id) actions.subscriptionsSkipped += 1;
    else conflicts.push({ table: "flex_push_subscriptions", key: sub.id, reason: "endpoint sudah ada dengan pemilik/key berbeda" });
  }

  const planRows = (table, sourceRows, targetRows, keyOf, payloadKeys, inserted, skipped) => {
    const currentByKey = new Map((targetRows ?? []).map((r) => [keyOf(r), r]));
    for (const row of sourceRows ?? []) {
      const current = currentByKey.get(keyOf(row));
      if (!current) actions[inserted] += 1;
      else if (samePayload(current, row, payloadKeys)) actions[skipped] += 1;
      else conflicts.push({ table, key: keyOf(row), reason: "record target dengan kunci sama berbeda isi" });
    }
  };
  planRows("flex_reminder_deliveries", data.flex_reminder_deliveries, target.reminders,
    (r) => `${r.user_id}|${r.period_id}|${r.day_jakarta}`,
    ["status", "updated_at"], "remindersInserted", "remindersSkipped");
  planRows("flex_push_test_limits", data.flex_push_test_limits, target.testLimits,
    (r) => r.user_id, ["last_test_at"], "testLimitsInserted", "testLimitsSkipped");
  planRows("flex_transaction_events", data.flex_transaction_events, target.events,
    (r) => r.id, ["wallet_revision", "kind", "transaction_ids", "created_at"], "eventsInserted", "eventsSkipped");

  const sourceEventIds = new Set((data.flex_transaction_events ?? []).map((e) => e.id));
  const targetEventIds = new Set((target.events ?? []).map((e) => e.id));
  for (const delivery of data.flex_transaction_deliveries ?? []) {
    if (!sourceEventIds.has(delivery.event_id) && !targetEventIds.has(delivery.event_id)) {
      conflicts.push({ table: "flex_transaction_deliveries", key: `${delivery.event_id}|${delivery.user_id}`, reason: "event_id delivery tidak ada di source events" });
    }
    if (!mappedIds.has(delivery.user_id)) {
      conflicts.push({ table: "flex_transaction_deliveries", key: `${delivery.event_id}|${delivery.user_id}`, reason: "user_id delivery tidak ada di mapping" });
    }
  }
  planRows("flex_transaction_deliveries", data.flex_transaction_deliveries, target.deliveries,
    (r) => `${r.event_id}|${r.user_id}`, ["status", "updated_at"], "deliveriesInserted", "deliveriesSkipped");

  return { mapping, conflicts, warnings, actions };
}
