// Transactional, conflict-first importer. Default is dry-run. Real import
// needs --apply and an export artifact. It never deletes/truncates and never
// updates a local password hash.
import path from "node:path";
import { loadExport, buildMapping, planImport, validateWalletState } from "./lib.js";
import { createPool, closePool } from "../../server/db/pool.js";
import { withTransaction } from "../../server/db/transaction.js";

const dir = path.resolve(process.argv.find((x) => x.startsWith("--dir="))?.slice(6) || process.env.MIGRATION_EXPORT_DIR || ".local-data/migration/export");
const apply = process.argv.includes("--apply");
const { data, manifest } = await loadExport(dir);
if (!manifest.snapshotConsistent) console.warn("WARNING: export bukan snapshot-consistent; final run wajib write freeze.");
const mapping = buildMapping(data);
if (mapping.problems.length) throw new Error(`Mapping invalid: ${mapping.problems.join("; ")}`);
const wallet = data.flex_wallet?.[0];
const walletProblems = validateWalletState(wallet?.state);
if (walletProblems.length) throw new Error(`Wallet invalid: ${walletProblems.join("; ")}`);

const pool = createPool();
try {
  const result = await withTransaction(pool, async (client) => {
    const target = {
      members: (await client.query("select * from public.flex_members order by member_key")).rows,
      users: (await client.query("select id, member_key, login_identifier, password_hash is not null as has_password, status, password_reset_required from public.app_users")).rows,
      wallet: (await client.query("select singleton, state, revision, updated_at, updated_by from public.flex_wallet where singleton")).rows[0] ?? null,
      subscriptions: (await client.query("select id,user_id,endpoint,p256dh,auth,created_at,updated_at from public.flex_push_subscriptions")).rows,
      reminders: (await client.query("select user_id,period_id,day_jakarta,status,updated_at from public.flex_reminder_deliveries")).rows,
      testLimits: (await client.query("select user_id,last_test_at from public.flex_push_test_limits")).rows,
      events: (await client.query("select id,wallet_revision,kind,transaction_ids,created_at from public.flex_transaction_events")).rows,
      deliveries: (await client.query("select event_id,user_id,status,updated_at from public.flex_transaction_deliveries")).rows,
    };
    const plan = planImport(data, target);
    if (plan.conflicts.length) throw new Error(`Import ABORT: ${JSON.stringify(plan.conflicts)}`);
    const existingMap = new Map(target.users.map((u) => [u.member_key, u]));
    const currentWallet = target.wallet;
    if (!apply) return { dryRun: true, members: target.members.length, users: target.users.length, walletRevision: currentWallet?.revision ?? null, ...plan.actions, warnings: plan.warnings };

    for (const row of mapping.rows) {
      const current = existingMap.get(row.member_key);
      await client.query(
        `insert into public.app_users(id, member_key, login_identifier, password_hash, password_reset_required, status)
         values ($1,$2,$3,NULL,$4,$5)
         on conflict (id) do update set password_reset_required = case when public.app_users.password_hash is null then excluded.password_reset_required else public.app_users.password_reset_required end,
           status = case when public.app_users.password_hash is null then excluded.status else public.app_users.status end,
           updated_at = now()`,
        [row.target_user_id, row.member_key, row.login_identifier, !current?.has_password, row.disabled ? "disabled" : "password_reset_required"],
      );
      await client.query(
        `insert into public.migration_identity_map(source_user_id,target_user_id,member_key,mapping_status)
         values ($1,$2,$3,$4)
         on conflict (source_user_id) do update set target_user_id=excluded.target_user_id, member_key=excluded.member_key, mapping_status=excluded.mapping_status, updated_at=now()`,
        [row.source_user_id, row.target_user_id, row.member_key, current?.has_password ? "existing_local_preserved" : row.mapping_status],
      );
    }
    if (!currentWallet) throw new Error("target wallet hilang");
    if (String(currentWallet.revision) === "0" || JSON.stringify(currentWallet.state) === JSON.stringify(wallet.state)) {
      // Disable the event trigger so historical transactions are preserved as-is
      // and not replayed as brand-new notifications.
      await client.query("alter table public.flex_wallet disable trigger flex_wallet_transaction_events");
      await client.query(`update public.flex_wallet set state=$1::jsonb, revision=$2, updated_at=$3, updated_by=$4 where singleton`, [JSON.stringify(wallet.state), wallet.revision, wallet.updated_at, mapping.rows.find((r) => r.source_user_id === wallet.updated_by)?.target_user_id ?? null]);
      await client.query("alter table public.flex_wallet enable trigger flex_wallet_transaction_events");
    }
    // Child rows use stable IDs/unique keys and only insert identical duplicates.
    for (const sub of data.flex_push_subscriptions) await client.query(`insert into public.flex_push_subscriptions(id,user_id,endpoint,p256dh,auth,created_at,updated_at) values($1,$2,$3,$4,$5,$6,$7) on conflict do nothing`, [sub.id, mapping.rows.find((row) => row.source_user_id === sub.user_id)?.target_user_id ?? (() => { throw new Error(`subscription ${sub.id} user_id tidak ada di mapping`); })(), sub.endpoint, sub.p256dh, sub.auth, sub.created_at, sub.updated_at ?? sub.created_at]);
    for (const row of data.flex_reminder_deliveries) await client.query(`insert into public.flex_reminder_deliveries(user_id,period_id,day_jakarta,status,updated_at) values($1,$2,$3,$4,$5) on conflict do nothing`, [mapping.rows.find((item) => item.source_user_id === row.user_id)?.target_user_id ?? (() => { throw new Error(`reminder ${row.user_id} user_id tidak ada di mapping`); })(),row.period_id,row.day_jakarta,row.status,row.updated_at]);
    for (const row of data.flex_push_test_limits) await client.query(`insert into public.flex_push_test_limits(user_id,last_test_at) values($1,$2) on conflict do nothing`, [mapping.rows.find((item) => item.source_user_id === row.user_id)?.target_user_id ?? (() => { throw new Error(`test limit ${row.user_id} user_id tidak ada di mapping`); })(),row.last_test_at]);
    for (const row of data.flex_transaction_events) await client.query(`insert into public.flex_transaction_events(id,wallet_revision,kind,transaction_ids,created_at) values($1,$2,$3,$4,$5) on conflict do nothing`, [row.id,row.wallet_revision,row.kind,row.transaction_ids,row.created_at]);
    for (const row of data.flex_transaction_deliveries) await client.query(`insert into public.flex_transaction_deliveries(event_id,user_id,status,updated_at) values($1,$2,$3,$4) on conflict do nothing`, [row.event_id,mapping.rows.find((item) => item.source_user_id === row.user_id)?.target_user_id ?? (() => { throw new Error(`delivery ${row.user_id} user_id tidak ada di mapping`); })(),row.status,row.updated_at]);
    return { dryRun: false, mapped: mapping.rows.length, ...plan.actions, warnings: plan.warnings };
  });
  console.log(JSON.stringify({ manifest: manifest.exportedAt, ...result }, null, 2));
} finally { await closePool(pool); }
