// FlexKas PRODUCTION data migration generator.
//
// Turns the PRIVATE recovery export into ONE self-contained, transactional SQL
// script that a PostgreSQL owner/migrator role runs against the FlexKas
// production database. It is intentionally separate from
// scripts/import-legacy-selected.mjs (which is local-host-locked): this tool
// never connects to a database itself, so it cannot leak a local dev database
// into production and it needs no database password.
//
// Guarantees (see docs/PRODUCTION-DATA-MIGRATION-REPORT.md):
//   * merges ONLY the seven recovery groups: transactions, dues periods
//     (verified identical), reminder deliveries, push-test limits,
//     income/expense/balance (derived). Never accounts, password hashes,
//     profiles, sessions, reset tokens, subscriptions, or audit events.
//   * maps members by member_key (source user_id -> flex_members.member_key ->
//     existing app_users.id). Never creates or deletes accounts.
//   * preserves existing production transactions/reminders/push-tests, never
//     edits history, never duplicates (idempotent by id / unique key).
//   * disables the flex_wallet transaction-event trigger around the merge so no
//     fake audit events and no "new transaction" push notifications are created.
//   * keeps the wallet JSON state structure and increments revision by 1 only
//     when a transaction is actually added.
//   * single transaction; validates before COMMIT and ROLLBACKs on any failure.
//   * dry-run mode (default) = identical work then ROLLBACK.
//
// Usage:
//   node scripts/migration/production-import.mjs --mode=dry-run --out=.local-data/prod-import-dry.sql
//   node scripts/migration/production-import.mjs --mode=apply   --out=.local-data/prod-import-apply.sql
//
// Then, on the VPS (never printing secrets):
//   docker exec -i <postgres-container> psql -U flexkas_migrator -d flexkas \
//     -v ON_ERROR_STOP=1 -f - < prod-import-dry.sql
import fs from "node:fs";
import path from "node:path";

const SOURCE = path.resolve(
  process.argv.find((a) => a.startsWith("--source="))?.slice(9) ||
    "FlexKas-Pemulihan-2026-12-10-PRIVATE/flexkas-data-PRIVATE.json",
);
const MODE = process.argv.find((a) => a.startsWith("--mode="))?.slice(7) || "dry-run";
const OUT = process.argv.find((a) => a.startsWith("--out="))?.slice(6) || "";

if (!["dry-run", "apply"].includes(MODE)) throw new Error(`mode tidak dikenal: ${MODE}`);

// ---- load + local validation ------------------------------------------------
const data = JSON.parse(fs.readFileSync(SOURCE, "utf8"));
if (!Array.isArray(data.wallet) || data.wallet.length !== 1) throw new Error("wallet source harus 1 baris");
if (!Array.isArray(data.profiles) || data.profiles.length !== 5) throw new Error("profiles source harus 5 baris");
if (!Array.isArray(data.reminders)) throw new Error("reminders source hilang");
if (!Array.isArray(data.tests)) throw new Error("tests source hilang");

const state = data.wallet[0].state;
const tx = state.transactions;
const periods = state.duesPeriods;

let income = 0, expense = 0;
for (const t of tx) t.type === "income" ? (income += t.amount) : (expense += t.amount);
const balance = income - expense;

const ids = new Set(tx.map((t) => t.id));
if (ids.size !== tx.length) throw new Error("id transaksi sumber berulang");
if (tx.length !== 38) throw new Error(`harapan 38 transaksi, dapat ${tx.length}`);
if (periods.length !== 63) throw new Error(`harapan 63 periode, dapat ${periods.length}`);
if (income !== 1235000 || expense !== 86000 || balance !== 1149000) {
  throw new Error(`nominal sumber tidak sesuai: income=${income} expense=${expense} balance=${balance}`);
}

// Exactly 5 members, full 5-way mapping, no stray users in the reminder/test rows.
const map = data.profiles.map((p) => ({ u: p.user_id, k: p.member_key }));
const known = new Set(map.map((m) => m.u));
for (const r of data.reminders) if (!known.has(r.user_id)) throw new Error(`reminder user tak termap: ${r.user_id}`);
for (const t of data.tests) if (!known.has(t.user_id)) throw new Error(`push-test user tak termap: ${t.user_id}`);

// ---- SQL helpers ------------------------------------------------------------
const q = (s) => "'" + String(s).replaceAll("'", "''") + "'";
const dollar = (tag, value) => `$${tag}$${JSON.stringify(value)}$${tag}$`;
const TX = dollar("tx", tx);
const REM = dollar("rem", data.reminders.map((r) => ({
  user_id: r.user_id, period_id: r.period_id, day_jakarta: r.day_jakarta, status: r.status, updated_at: r.updated_at,
})));
const TST = dollar("tst", data.tests.map((t) => ({ user_id: t.user_id, last_test_at: t.last_test_at })));
const MAP = dollar("map", map);
const PER = dollar("per", periods);

const lines = [];
const L = (s = "") => lines.push(s);

L("\\set ON_ERROR_STOP on");
L("\\echo '=== FlexKas production import (" + MODE + ") ==='");
L("BEGIN;");
L("");
L("-- Guard 1: production must already carry the exact seed dues periods.");
L("DO $g1$ BEGIN");
L("  IF (SELECT (state->'duesPeriods') FROM public.flex_wallet WHERE singleton) IS DISTINCT FROM " + PER + "::jsonb THEN");
L("    RAISE EXCEPTION 'dues periods production berbeda dari sumber; hentikan';");
L("  END IF;");
L("  IF (SELECT count(*) FROM public.app_users) <> 5 THEN");
L("    RAISE EXCEPTION 'production harus punya tepat 5 akun; hentikan';");
L("  END IF;");
L("  IF EXISTS (");
L("    SELECT 1 FROM (SELECT x->>'u' uid, x->>'k' mk FROM jsonb_array_elements(" + MAP + "::jsonb) x) m");
L("    LEFT JOIN public.app_users u ON u.member_key = m.mk WHERE u.id IS NULL) THEN");
L("    RAISE EXCEPTION 'ada anggota sumber tanpa akun production; hentikan';");
L("  END IF;");
L("END $g1$;");
L("");
L("\\echo '--- BEFORE ---'");
L("SELECT jsonb_build_object(");
L("  'revision', revision,");
L("  'transactions', jsonb_array_length(state->'transactions'),");
L("  'dues_periods', jsonb_array_length(state->'duesPeriods'),");
L("  'reminders', (SELECT count(*) FROM public.flex_reminder_deliveries),");
L("  'push_tests', (SELECT count(*) FROM public.flex_push_test_limits),");
L("  'transaction_events', (SELECT count(*) FROM public.flex_transaction_events),");
L("  'identity_map', (SELECT count(*) FROM public.migration_identity_map)) AS before");
L("FROM public.flex_wallet WHERE singleton;");
L("");
L("-- Merge ONLY missing transactions, preserving the existing JSON state,");
L("-- with the notification trigger disabled so no fake events/notifications.");
L("ALTER TABLE public.flex_wallet DISABLE TRIGGER flex_wallet_transaction_events;");
L("UPDATE public.flex_wallet w");
L("SET state = jsonb_set(w.state, '{transactions}',");
L("      (w.state->'transactions') || (");
L("        SELECT coalesce(jsonb_agg(s), '[]'::jsonb)");
L("        FROM jsonb_array_elements(" + TX + "::jsonb) s");
L("        WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(w.state->'transactions') e WHERE e->>'id' = s->>'id'))),");
L("    revision = w.revision + 1,");
L("    updated_at = now()");
L("WHERE w.singleton");
L("  AND EXISTS (SELECT 1 FROM jsonb_array_elements(" + TX + "::jsonb) s");
L("              WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(w.state->'transactions') e WHERE e->>'id' = s->>'id'));");
L("ALTER TABLE public.flex_wallet ENABLE TRIGGER flex_wallet_transaction_events;");
L("");
L("-- Reminder deliveries: mapped by member_key, insert-only, idempotent.");
L("WITH m AS (SELECT x->>'u' uid, x->>'k' mk FROM jsonb_array_elements(" + MAP + "::jsonb) x)");
L("INSERT INTO public.flex_reminder_deliveries(user_id, period_id, day_jakarta, status, updated_at)");
L("SELECT u.id, r->>'period_id', (r->>'day_jakarta')::date, r->>'status', (r->>'updated_at')::timestamptz");
L("FROM jsonb_array_elements(" + REM + "::jsonb) r");
L("JOIN m ON m.uid = r->>'user_id'");
L("JOIN public.app_users u ON u.member_key = m.mk");
L("ON CONFLICT (user_id, period_id, day_jakarta) DO NOTHING;");
L("");
L("-- Push-test limits: mapped by member_key, insert-only, idempotent.");
L("WITH m AS (SELECT x->>'u' uid, x->>'k' mk FROM jsonb_array_elements(" + MAP + "::jsonb) x)");
L("INSERT INTO public.flex_push_test_limits(user_id, last_test_at)");
L("SELECT u.id, (t->>'last_test_at')::timestamptz");
L("FROM jsonb_array_elements(" + TST + "::jsonb) t");
L("JOIN m ON m.uid = t->>'user_id'");
L("JOIN public.app_users u ON u.member_key = m.mk");
L("ON CONFLICT (user_id) DO NOTHING;");
L("");
L("\\echo '--- AFTER (projected) ---'");
L("SELECT jsonb_build_object(");
L("  'revision', revision,");
L("  'transactions', jsonb_array_length(state->'transactions'),");
L("  'income', (SELECT coalesce(sum((t->>'amount')::numeric) FILTER (WHERE t->>'type'='income'),0) FROM jsonb_array_elements(state->'transactions') t),");
L("  'expense', (SELECT coalesce(sum((t->>'amount')::numeric) FILTER (WHERE t->>'type'='expense'),0) FROM jsonb_array_elements(state->'transactions') t),");
L("  'reminders', (SELECT count(*) FROM public.flex_reminder_deliveries),");
L("  'push_tests', (SELECT count(*) FROM public.flex_push_test_limits),");
L("  'transaction_events', (SELECT count(*) FROM public.flex_transaction_events)) AS after");
L("FROM public.flex_wallet WHERE singleton;");
L("");
L("-- Hard validation: any failure raises inside the transaction and aborts.");
L("DO $v$");
L("DECLARE");
L("  w record; legacy int; limits int; inc numeric; exp numeric;");
L("BEGIN");
L("  SELECT * INTO w FROM public.flex_wallet WHERE singleton;");
L("  IF jsonb_array_length(w.state->'transactions') <> 38 THEN RAISE EXCEPTION 'tx count bukan 38: %', jsonb_array_length(w.state->'transactions'); END IF;");
L("  IF jsonb_array_length(w.state->'duesPeriods') <> 63 THEN RAISE EXCEPTION 'periode bukan 63'; END IF;");
L("  SELECT coalesce(sum((t->>'amount')::numeric) FILTER (WHERE t->>'type'='income'),0),");
L("         coalesce(sum((t->>'amount')::numeric) FILTER (WHERE t->>'type'='expense'),0)");
L("    INTO inc, exp FROM jsonb_array_elements(w.state->'transactions') t;");
L("  IF inc <> 1235000 OR exp <> 86000 OR (inc - exp) <> 1149000 THEN");
L("    RAISE EXCEPTION 'nominal tidak sesuai: inc=% exp=%', inc, exp;");
L("  END IF;");
L("  WITH m AS (SELECT x->>'u' uid, x->>'k' mk FROM jsonb_array_elements(" + MAP + "::jsonb) x)");
L("  SELECT count(*) INTO legacy");
L("  FROM jsonb_array_elements(" + REM + "::jsonb) r");
L("  JOIN m ON m.uid = r->>'user_id'");
L("  JOIN public.app_users u ON u.member_key = m.mk");
L("  JOIN public.flex_reminder_deliveries d ON d.user_id=u.id AND d.period_id=r->>'period_id' AND d.day_jakarta=(r->>'day_jakarta')::date;");
L("  IF legacy <> 75 THEN RAISE EXCEPTION 'reminder legacy hadir bukan 75: %', legacy; END IF;");
L("  WITH m AS (SELECT x->>'u' uid, x->>'k' mk FROM jsonb_array_elements(" + MAP + "::jsonb) x)");
L("  SELECT count(*) INTO limits FROM jsonb_array_elements(" + TST + "::jsonb) t JOIN m ON m.uid=t->>'user_id' JOIN public.app_users u ON u.member_key=m.mk JOIN public.flex_push_test_limits p ON p.user_id=u.id;");
L("  IF limits <> 5 THEN RAISE EXCEPTION 'push-test limits hadir bukan 5: %', limits; END IF;");
L("  IF (SELECT count(*) FROM public.flex_transaction_events) <> 0 THEN");
L("    RAISE EXCEPTION 'transaction_events harus tetap 0 (tidak ada event palsu)';");
L("  END IF;");
L("  RAISE NOTICE 'VALIDATION OK';");
L("END $v$;");
L("");
L("\\if :apply");
L("COMMIT;");
L("\\echo 'COMMITTED';");
L("\\else");
L("ROLLBACK;");
L("\\echo 'DRY-RUN ROLLED BACK';");
L("\\endif");

const sql = lines.join("\n") + "\n";
if (OUT) {
  fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
  fs.writeFileSync(path.resolve(OUT), sql, "utf8");
  console.log(JSON.stringify({
    mode: MODE, out: OUT,
    source: path.relative(process.cwd(), SOURCE),
    sourceTx: tx.length, sourcePeriods: periods.length,
    sourceReminders: data.reminders.length, sourcePushTests: data.tests.length,
    income, expense, balance,
  }, null, 2));
} else {
  process.stdout.write(sql);
}
