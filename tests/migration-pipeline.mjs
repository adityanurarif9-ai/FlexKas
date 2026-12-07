// End-to-end rehearsal of the migration tooling with PGlite as the target.
// PGlite is not PostgreSQL 18 production proof, but it runs the real schema,
// real import SQL and real reconciliation code. Fixtures are synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { canonical, loadExport, planImport, sha256, summarizeExport, summarizeTargetShape, compareSummaries, SOURCE_TABLES } from "../scripts/migration/lib.js";

const SOURCE_UUIDS = { adit: "11111111-1111-4111-8111-111111111111", rainer: "22222222-2222-4222-8222-222222222222", kiandra: "33333333-3333-4333-8333-333333333333", bima: "44444444-4444-4444-8444-444444444444", fakhri: "55555555-5555-4555-8555-555555555555" };
const members = [
  ["adit", "Adit", "Leader", "viewer"], ["rainer", "Rainer", "Wakil Leader", "viewer"],
  ["kiandra", "Kiandra", "Keamanan", "viewer"], ["bima", "Bima", "Kreatif", "viewer"],
  ["fakhri", "Fakhri", "Bendahara", "admin"],
].map(([member_key, display_name, display_role, access_role]) => ({ member_key, display_name, login_email: `${member_key}@flexboxstudio.site`, display_role, access_role }));

function fixture() {
  const state = {
    demo: false, teamRosterVersion: 1, monthlyDues: 5000, weeklyDues: 5000, duesFrequency: "weekly",
    openingBalance: 0, selectedDuesPeriod: "2026-W01",
    members: members.map((m) => ({ id: `flexbox-${m.member_key}`, name: m.display_name, role: m.display_role })),
    duesPeriods: [
      { id: "2026-W01", year: 2026, week: 1, start: "2026-01-01", end: "2026-01-07" },
      { id: "2026-W02", year: 2026, week: 2, start: "2026-01-08", end: "2026-01-14" },
    ],
    transactions: [
      { id: "t-income-1", type: "income", category: "Iuran", memberId: "flexbox-adit", duesPeriod: "2026-W01", amount: 5000, title: "Iuran Adit", date: "2026-01-02", paymentBatch: "batch-1" },
      { id: "t-income-2", type: "income", category: "Iuran", memberId: "flexbox-adit", duesPeriod: "2026-W01", amount: 5000, title: "Iuran Adit cicilan", date: "2026-01-03", paymentBatch: "batch-2" },
      { id: "t-income-3", type: "income", category: "Iuran", memberId: "flexbox-bima", duesPeriod: "2026-W02", amount: 6000, title: "Iuran Bima lebih", date: "2026-01-09" },
      { id: "t-expense-1", type: "expense", category: "Operasional", amount: 3000, title: "Kertas", date: "2026-01-04" },
    ],
  };
  return {
    flex_members: members,
    auth_users: Object.entries(SOURCE_UUIDS).map(([key, id]) => ({ id, email: `${key}@flexboxstudio.site`, email_confirmed_at: "2026-01-01T00:00:00Z", disabled_at: null, banned_until: null })),
    flex_profiles: Object.entries(SOURCE_UUIDS).map(([member_key, user_id]) => ({ user_id, member_key, created_at: "2026-01-01T00:00:00Z" })),
    flex_wallet: [{ singleton: true, state, revision: 7, updated_at: "2026-01-10T00:00:00Z", updated_by: SOURCE_UUIDS.fakhri }],
    flex_push_subscriptions: [{ id: "aaaaaaaa-0000-4000-8000-000000000001", user_id: SOURCE_UUIDS.adit, endpoint: "https://fcm.googleapis.com/synthetic-test-endpoint", p256dh: "p".repeat(87), auth: "a".repeat(22), created_at: "2026-01-05T00:00:00Z", updated_at: "2026-01-05T00:00:00Z" }],
    flex_reminder_deliveries: [{ user_id: SOURCE_UUIDS.bima, period_id: "2026-W01", day_jakarta: "2026-01-06", status: "sent", updated_at: "2026-01-06T00:00:00Z" }],
    flex_push_test_limits: [{ user_id: SOURCE_UUIDS.rainer, last_test_at: "2026-01-07T00:00:00Z" }],
    flex_transaction_events: [{ id: "bbbbbbbb-0000-4000-8000-000000000001", wallet_revision: 7, kind: "income", transaction_ids: ["t-income-1", "t-income-2", "t-income-3"], created_at: "2026-01-10T00:00:00Z" }],
    flex_transaction_deliveries: [{ event_id: "bbbbbbbb-0000-4000-8000-000000000001", user_id: SOURCE_UUIDS.adit, status: "sent", updated_at: "2026-01-10T00:00:00Z" }],
  };
}

async function writeExport(dir, data) {
  await writeFile(path.join(dir, "flex_members.jsonl"), "");
  const tables = {};
  for (const table of SOURCE_TABLES) {
    const rows = data[table.name];
    const text = table.file.endsWith(".jsonl") ? rows.map((r) => canonical(r)).join("\n") + (rows.length ? "\n" : "") : canonical(rows);
    await writeFile(path.join(dir, table.file), text, "utf8");
    tables[table.name] = { rows: rows.length, sha256: sha256(text) };
  }
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify({ formatVersion: 1, source: "fixture", exportedAt: "2026-01-10T00:00:00Z", snapshotConsistent: false, tables }));
}

async function targetSnapshot(db) {
  const q = async (sql) => (await db.query(sql)).rows;
  return {
    members: await q("select * from public.flex_members order by member_key"),
    users: await q("select id, member_key, login_identifier from public.app_users order by member_key"),
    wallet: (await q("select singleton,state,revision,updated_at,updated_by from public.flex_wallet where singleton"))[0] ?? null,
    subscriptions: await q("select id,user_id,endpoint,p256dh,auth,created_at,updated_at from public.flex_push_subscriptions order by id"),
    reminders: await q("select user_id,period_id,day_jakarta,status,updated_at from public.flex_reminder_deliveries order by user_id,period_id,day_jakarta"),
    testLimits: await q("select user_id,last_test_at from public.flex_push_test_limits order by user_id"),
    events: await q("select id,wallet_revision,kind,transaction_ids,created_at from public.flex_transaction_events order by id"),
    deliveries: await q("select event_id,user_id,status,updated_at from public.flex_transaction_deliveries order by event_id,user_id"),
  };
}

// Mirrors scripts/migration/import-target.mjs apply path; PGlite has no pg Pool.
async function applyImport(db, data, mapping) {
  const wallet = data.flex_wallet[0];
  const bySource = new Map(mapping.rows.map((r) => [r.source_user_id, r.target_user_id]));
  await db.exec("begin");
  try {
    for (const row of mapping.rows) {
      await db.query(`insert into public.app_users(id,member_key,login_identifier,password_hash,password_reset_required,status) values($1,$2,$3,NULL,true,'password_reset_required') on conflict (id) do nothing`, [row.target_user_id, row.member_key, row.login_identifier]);
      await db.query(`insert into public.migration_identity_map(source_user_id,target_user_id,member_key,mapping_status) values($1,$2,$3,$4) on conflict (source_user_id) do update set target_user_id=excluded.target_user_id, member_key=excluded.member_key, mapping_status=excluded.mapping_status, updated_at=now()`, [row.source_user_id, row.target_user_id, row.member_key, row.mapping_status]);
    }
    // Load wallet with the notification trigger disabled so historical
    // transactions are NOT replayed as brand-new events.
    await db.exec("alter table public.flex_wallet disable trigger flex_wallet_transaction_events");
    await db.query(`update public.flex_wallet set state=$1::jsonb, revision=$2, updated_at=$3, updated_by=$4 where singleton`, [JSON.stringify(wallet.state), wallet.revision, wallet.updated_at, bySource.get(wallet.updated_by) ?? null]);
    await db.exec("alter table public.flex_wallet enable trigger flex_wallet_transaction_events");
    for (const s of data.flex_push_subscriptions) await db.query(`insert into public.flex_push_subscriptions(id,user_id,endpoint,p256dh,auth,created_at,updated_at) values($1,$2,$3,$4,$5,$6,$7) on conflict do nothing`, [s.id, s.user_id, s.endpoint, s.p256dh, s.auth, s.created_at, s.updated_at]);
    for (const r of data.flex_reminder_deliveries) await db.query(`insert into public.flex_reminder_deliveries(user_id,period_id,day_jakarta,status,updated_at) values($1,$2,$3,$4,$5) on conflict do nothing`, [r.user_id, r.period_id, r.day_jakarta, r.status, r.updated_at]);
    for (const r of data.flex_push_test_limits) await db.query(`insert into public.flex_push_test_limits(user_id,last_test_at) values($1,$2) on conflict do nothing`, [r.user_id, r.last_test_at]);
    for (const e of data.flex_transaction_events) await db.query(`insert into public.flex_transaction_events(id,wallet_revision,kind,transaction_ids,created_at) values($1,$2,$3,$4,$5) on conflict do nothing`, [e.id, e.wallet_revision, e.kind, e.transaction_ids, e.created_at]);
    for (const d of data.flex_transaction_deliveries) await db.query(`insert into public.flex_transaction_deliveries(event_id,user_id,status,updated_at) values($1,$2,$3,$4) on conflict do nothing`, [d.event_id, d.user_id, d.status, d.updated_at]);
    await db.exec("commit");
  } catch (error) { await db.exec("rollback"); throw error; }
}

test("export artifact -> import plan -> import -> reconcile -> idempotent re-import", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "flexkas-export-"));
  const db = new PGlite();
  try {
    const data = fixture();
    await writeExport(dir, data);

    const loaded = await loadExport(dir);
    assert.deepEqual(loaded.data.flex_wallet[0].state, data.flex_wallet[0].state, "JSONB state harus identik, bukan string tersarang");
    await writeFile(path.join(dir, "flex_wallet.json"), "{}\n");
    await assert.rejects(loadExport(dir), /checksum flex_wallet/);
    await writeExport(dir, data);

    for (const file of ["0001_initial_schema.sql", "0002_auth_accounts.sql", "0003_identity_mapping.sql"]) {
      await db.exec(await readFile(new URL(`../database/migrations/${file}`, import.meta.url), "utf8"));
    }
    // Local development state that must be preserved by the importer.
    await db.query("insert into public.app_users(id,member_key,login_identifier,password_hash,password_reset_required,status) values($1,'fakhri','fakhri@flexboxstudio.site','$argon2id$localhash-preserved-000000000000',false,'active')", ["99999999-9999-4999-8999-999999999999"]);
    await db.query("insert into public.app_users(member_key,login_identifier,password_hash,password_reset_required,status) select member_key, login_email, '$argon2id$localhash-preserved-000000000001', false, 'active' from public.flex_members where member_key <> 'fakhri'");

    const plan = planImport(data, await targetSnapshot(db));
    // Local development accounts own the member keys with other UUIDs. The
    // importer must report the conflict instead of overwriting them.
    assert.equal(plan.conflicts.filter((c) => c.table === "app_users").length, 5);
    assert.ok(plan.conflicts.every((c) => c.reason !== "UUID target terikat member lain"));
    assert.equal(plan.actions.usersPreservedLocal, 0);

    // Local accounts occupy member_key with different UUIDs -> real importer aborts.
    const mapping = plan.mapping;
    await assert.rejects(
      (async () => {
        for (const row of mapping.rows) {
          const existing = (await db.query("select id from public.app_users where member_key=$1", [row.member_key])).rows[0];
          if (existing && existing.id !== row.target_user_id) throw new Error(`Import ABORT: ${row.member_key}: UUID target berbeda`);
        }
      })(),
      /UUID target berbeda/,
    );

    // Rehearsal target: no accounts and no wallet row (simulates a fresh DB whose
    // wallet seed was replaced by the import).
    await db.exec("delete from public.flex_wallet; delete from public.app_users;");
    const freshPlan = planImport(data, await targetSnapshot(db));
    assert.deepEqual(freshPlan.conflicts.map((c) => c.table), ["flex_wallet"]);
    assert.equal(freshPlan.actions.usersCreated, 5);
    // Restore the schema seed wallet row (same insert as 0001) before importing.
    await db.exec(`insert into public.flex_wallet(singleton,state) select true, jsonb_build_object('demo',false,'teamRosterVersion',1,'weeklyDues',5000,'duesFrequency','weekly','openingBalance',0,'duesPeriods','[]'::jsonb,'members','[]'::jsonb,'transactions','[]'::jsonb) on conflict (singleton) do nothing`);
    await applyImport(db, data, freshPlan.mapping);

    const source = summarizeExport(data);
    const target = summarizeTargetShape(await targetSnapshot(db));
    assert.deepEqual(compareSummaries(source, target), []);
    assert.equal(source.financial.totalIncome, "16000");
    assert.equal(source.financial.totalExpense, "3000");
    assert.equal(source.financial.closingBalance, "13000");
    assert.equal(source.financial.dues.installmentAllocations, 1);
    assert.equal(source.financial.dues.overpaid, 2);
    assert.equal(source.financial.dues.paidInFull, 0);

    const users = (await db.query("select id, member_key, password_reset_required, status, password_hash from public.app_users order by member_key")).rows;
    assert.equal(users.length, 5);
    assert.equal(users.filter((u) => u.password_reset_required).length, 5);
    assert.ok(users.every((u) => u.password_hash === null));
    assert.deepEqual(users.map((u) => u.id), Object.values(SOURCE_UUIDS).sort((a, b) => users.find((u) => u.id === a).member_key.localeCompare(users.find((u) => u.id === b).member_key)));
    assert.equal((await db.query("select count(*)::int c from public.migration_identity_map")).rows[0].c, 5);

    // Historical notifications must not be replayed: statuses and timestamps preserved.
    assert.equal((await db.query("select status from public.flex_transaction_deliveries")).rows[0].status, "sent");
    assert.equal((await db.query("select status from public.flex_reminder_deliveries")).rows[0].status, "sent");
    assert.equal((await db.query("select count(*)::int c from public.flex_transaction_events")).rows[0].c, 1);

    // Wallet revision preserved; import must not trigger new transaction events.
    const wallet = (await db.query("select revision, updated_at, updated_by from public.flex_wallet")).rows[0];
    assert.equal(String(wallet.revision), "7");
    assert.equal(wallet.updated_by, SOURCE_UUIDS.fakhri);
    assert.equal(new Date(wallet.updated_at).toISOString(), "2026-01-10T00:00:00.000Z");

    // Idempotent re-run on the same target.
    const again = planImport(data, await targetSnapshot(db));
    assert.deepEqual(again.conflicts, []);
    await applyImport(db, data, again.mapping);
    assert.deepEqual(compareSummaries(source, summarizeTargetShape(await targetSnapshot(db))), []);
    assert.equal((await db.query("select count(*)::int c from public.flex_push_subscriptions")).rows[0].c, 1);
    assert.equal((await db.query("select count(*)::int c from public.flex_transaction_events")).rows[0].c, 1);
    assert.equal((await db.query("select count(*)::int c from public.flex_transaction_deliveries")).rows[0].c, 1);

    // Authorization on migrated data: Fakhri admin, viewers blocked, CAS enforced.
    const snapshot = (await db.query("select public.get_flex_wallet_snapshot($1) s", [SOURCE_UUIDS.adit])).rows[0].s;
    assert.equal(snapshot.profile.access_role, "viewer");
    assert.equal(String(snapshot.revision), "7");
    assert.equal(snapshot.state.transactions.length, 4);
    // Imported accounts are password_reset_required: even Fakhri cannot mutate
    // until a controlled reset completes.
    await assert.rejects(db.query("select public.save_flex_wallet($1,$2::jsonb,$3)", [SOURCE_UUIDS.fakhri, JSON.stringify(snapshot.state), 7]), /Hanya Fakhri/);
    await db.query("update public.app_users set status='active', password_reset_required=false where member_key='fakhri'");
    await assert.rejects(db.query("select public.save_flex_wallet($1,$2::jsonb,$3)", [SOURCE_UUIDS.adit, JSON.stringify(snapshot.state), 7]), /Hanya Fakhri/);
    await assert.rejects(db.query("select public.save_flex_wallet($1,$2::jsonb,$3)", [SOURCE_UUIDS.fakhri, JSON.stringify(snapshot.state), 6]), /Kas sudah berubah/);
    const saved = (await db.query("select public.save_flex_wallet($1,$2::jsonb,$3) s", [SOURCE_UUIDS.fakhri, JSON.stringify({ ...snapshot.state, transactions: [...snapshot.state.transactions, { id: "t-new", type: "income", category: "Donasi", amount: 2000, title: "Donasi", date: "2026-01-11" }] }), 7])).rows[0].s;
    assert.equal(String(saved.revision), "8");
    assert.equal(saved.state.transactions.length, 5);
  } finally {
    await db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
