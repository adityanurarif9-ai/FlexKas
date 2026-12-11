// FlexKas: import ONLY the seven legacy target groups into the LOCAL PostgreSQL.
// Groups: 38 transactions, 63 dues periods, income/expense/balance (derived),
// 75 reminder deliveries, 5 push-test limits.
// NEVER imports accounts / password hashes / profiles / sessions / reset tokens.
// Members and identities are mapped to EXISTING local app_users via member_key.
//
// Usage:
//   node --env-file-if-exists=.env.local scripts/import-legacy-selected.mjs           # dry-run (rolls back)
//   node --env-file-if-exists=.env.local scripts/import-legacy-selected.mjs --apply   # commit inside one transaction
//
// Idempotent: re-running --apply adds nothing new and never overwrites existing rows.
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const SOURCE = path.resolve('FlexKas-Pemulihan-2026-12-10-PRIVATE/flexkas-data-PRIVATE.json');
const APPLY = process.argv.includes('--apply');

const LOCAL_HOSTS = new Set(['127.0.0.1', '::1', 'localhost', '']);
const fail = (m) => { console.error('ABORT: ' + m); process.exit(1); };

function parseDbUrl(raw) {
  if (!raw) fail('DATABASE_URL is not set');
  let u; try { u = new URL(raw); } catch { fail('DATABASE_URL is not a valid URL'); }
  if (!LOCAL_HOSTS.has(u.hostname)) fail(`refusing non-local host "${u.hostname}" (local-only import)`);
  return raw;
}

const data = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
const srcState = data.wallet[0].state;
const srcTx = srcState.transactions;
const srcPeriods = srcState.duesPeriods;
const srcReminders = data.reminders;
const srcTests = data.tests;

// The same export also lives in flexkas-kas.json; the PRIVATE file is used as the
// single authoritative source so no group is imported twice.
const client = new pg.Client({ connectionString: parseDbUrl(process.env.DATABASE_URL) });
await client.connect();

const report = { source: SOURCE, mode: APPLY ? 'APPLY' : 'DRY-RUN', wallet: {}, reminders: {}, pushTests: {}, validation: {} };

try {
  await client.query('BEGIN');

  // ---- audit local state -------------------------------------------------
  const members = (await client.query('select member_key from public.flex_members')).rows.map(r => r.member_key);
  if (members.length !== 5) fail(`expected 5 local members, found ${members.length}`);

  const localUsers = (await client.query('select id, member_key from public.app_users')).rows;
  const localByMember = new Map(localUsers.map(r => [r.member_key, r.id]));

  const srcMemberByUser = new Map(data.profiles.map(p => [p.user_id, p.member_key]));

  const mapUser = (srcUserId, where) => {
    const mk = srcMemberByUser.get(srcUserId);
    if (!mk) fail(`${where}: no source profile for user ${srcUserId}`);
    const lid = localByMember.get(mk);
    if (!lid) fail(`${where}: no existing local app_user for member_key "${mk}" (will not create accounts)`);
    return lid;
  };

  // ---- group 1 & 2: wallet transactions + dues periods -------------------
  const wallet = (await client.query('select state, revision from public.flex_wallet where singleton')).rows[0];
  if (!wallet) fail('no flex_wallet singleton row');
  const localState = wallet.state;
  const localTx = Array.isArray(localState.transactions) ? localState.transactions : [];

  if (localState.duesPeriods.length !== srcPeriods.length || JSON.stringify(localState.duesPeriods) !== JSON.stringify(srcPeriods)) {
    fail(`dues periods differ: local ${localState.duesPeriods.length} vs source ${srcPeriods.length}`);
  }

  const srcIds = new Set(srcTx.map(t => t.id));
  if (srcIds.size !== srcTx.length) fail('duplicate transaction ids in source');
  const haveIds = new Set(localTx.map(t => t.id));
  const missing = srcTx.filter(t => !haveIds.has(t.id));
  const merged = [...localTx, ...missing];

  report.wallet = {
    periods_local_before: localState.duesPeriods.length,
    periods_imported: srcPeriods.length,
    periods_already_present: true,
    transactions_before: localTx.length,
    transactions_to_add: missing.length,
    transactions_after: merged.length,
    revision_before: Number(wallet.revision),
  };

  // The transaction-event trigger would fabricate rows outside the seven groups.
  // Disable it for this transaction so flex_transaction_events stays empty (as in source).
  await client.query('ALTER TABLE public.flex_wallet DISABLE TRIGGER flex_wallet_transaction_events');
  if (missing.length > 0) {
    await client.query(
      'update public.flex_wallet set state = $1::jsonb, revision = revision + 1, updated_at = now() where singleton',
      [JSON.stringify({ ...localState, transactions: merged })]
    );
    report.wallet.revision_after = Number(wallet.revision) + 1;
  } else {
    report.wallet.revision_after = Number(wallet.revision);
  }
  await client.query('ALTER TABLE public.flex_wallet ENABLE TRIGGER flex_wallet_transaction_events');

  // ---- group 6: reminder deliveries -------------------------------------
  if (srcReminders.reduce((n, r) => n + (mapUser(r.user_id, 'reminder') ? 0 : 1), 0) !== 0) fail('unmapped reminder user');

  let remInserted = 0, remExisting = 0;
  for (const r of srcReminders) {
    const uid = mapUser(r.user_id, 'reminder');
    const res = await client.query(
      `insert into public.flex_reminder_deliveries(user_id, period_id, day_jakarta, status, updated_at)
       values ($1, $2, $3, $4, $5)
       on conflict (user_id, period_id, day_jakarta) do nothing
       returning 1`,
      [uid, r.period_id, r.day_jakarta, r.status, r.updated_at]
    );
    res.rowCount === 1 ? remInserted++ : remExisting++;
  }
  report.reminders = { source_rows: srcReminders.length, inserted: remInserted, already_present: remExisting };

  // ---- group 7: push test limits ----------------------------------------
  let pushInserted = 0, pushExisting = 0;
  for (const t of srcTests) {
    const uid = mapUser(t.user_id, 'push test');
    const res = await client.query(
      `insert into public.flex_push_test_limits(user_id, last_test_at)
       values ($1, $2)
       on conflict (user_id) do nothing
       returning 1`,
      [uid, t.last_test_at]
    );
    res.rowCount === 1 ? pushInserted++ : pushExisting++;
  }
  report.pushTests = { source_rows: srcTests.length, inserted: pushInserted, already_present: pushExisting };

  // ---- validation --------------------------------------------------------
  const finalWallet = (await client.query("select state, revision from public.flex_wallet where singleton")).rows[0];
  const fTx = finalWallet.state.transactions;
  let income = 0, expense = 0;
  for (const t of fTx) t.type === 'income' ? (income += t.amount) : (expense += t.amount);

  // legacy reminder rows present (matched by mapped user + period + day)
  let remMatched = 0;
  for (const r of srcReminders) {
    const uid = mapUser(r.user_id, 'reminder');
    const res = await client.query(
      `select 1 from public.flex_reminder_deliveries where user_id=$1 and period_id=$2 and day_jakarta=$3`,
      [uid, r.period_id, r.day_jakarta]
    );
    remMatched += res.rowCount;
  }

  const remTotal = (await client.query('select count(*)::int n from public.flex_reminder_deliveries')).rows[0].n;
  const pushTotal = (await client.query('select count(*)::int n from public.flex_push_test_limits')).rows[0].n;
  const evtTotal = (await client.query('select count(*)::int n from public.flex_transaction_events')).rows[0].n;

  report.validation = {
    transactions: fTx.length,
    transactions_target: 38,
    dues_periods: finalWallet.state.duesPeriods.length,
    dues_periods_target: 63,
    income, income_target: 1235000,
    expense, expense_target: 86000,
    balance: income - expense, balance_target: 1149000,
    legacy_reminders_present: remMatched, legacy_reminders_target: 75,
    reminders_table_total: remTotal,
    push_tests_table_total: pushTotal, push_tests_target: 5,
    transaction_events_total: evtTotal,
  };

  const v = report.validation;
  const ok = v.transactions === v.transactions_target && v.dues_periods === v.dues_periods_target
    && v.income === v.income_target && v.expense === v.expense_target && v.balance === v.balance_target
    && v.legacy_reminders_present === v.legacy_reminders_target && v.push_tests_table_total === v.push_tests_target
    && evtTotal === 0;
  report.validation.all_targets_ok = ok;

  if (!ok) {
    await client.query('ROLLBACK');
    report.result = 'FAILED_VALIDATION_ROLLED_BACK';
  } else if (APPLY) {
    await client.query('COMMIT');
    report.result = 'COMMITTED';
  } else {
    await client.query('ROLLBACK');
    report.result = 'DRY_RUN_ROLLED_BACK';
  }
} catch (err) {
  try { await client.query('ROLLBACK'); } catch {}
  report.error = err.message;
  report.result = 'ERROR_ROLLED_BACK';
} finally {
  await client.end();
}

console.log(JSON.stringify(report, null, 2));
process.exit(report.result === 'COMMITTED' || report.result === 'DRY_RUN_ROLLED_BACK' ? 0 : 1);
