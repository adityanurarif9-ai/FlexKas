import path from "node:path";
import { loadExport, summarizeExport, summarizeTargetShape, compareSummaries } from "./lib.js";
import { createPool, closePool } from "../../server/db/pool.js";

const dir = path.resolve(process.argv.find((x) => x.startsWith("--dir="))?.slice(6) || process.env.MIGRATION_EXPORT_DIR || ".local-data/migration/export");
const { data, manifest } = await loadExport(dir);
const pool = createPool();
try {
  const q = async (sql) => (await pool.query(sql)).rows;
  const target = {
    members: await q("select * from public.flex_members order by member_key"),
    users: await q("select id, member_key from public.app_users order by member_key"),
    wallet: (await q("select singleton,state,revision,updated_at,updated_by from public.flex_wallet where singleton"))[0] ?? null,
    subscriptions: await q("select id,user_id,endpoint,p256dh,auth,created_at,updated_at from public.flex_push_subscriptions order by id"),
    reminders: await q("select user_id,period_id,day_jakarta,status,updated_at from public.flex_reminder_deliveries order by user_id,period_id,day_jakarta"),
    testLimits: await q("select user_id,last_test_at from public.flex_push_test_limits order by user_id"),
    events: await q("select id,wallet_revision,kind,transaction_ids,created_at from public.flex_transaction_events order by id"),
    deliveries: await q("select event_id,user_id,status,updated_at from public.flex_transaction_deliveries order by event_id,user_id"),
  };
  const source = summarizeExport(data), targetSummary = summarizeTargetShape(target);
  const discrepancies = compareSummaries(source, targetSummary);
  const result = { status: discrepancies.length ? "BLOCKED" : "PASS", snapshotConsistent: manifest.snapshotConsistent, source, target: targetSummary, discrepancyCount: discrepancies.length, discrepancies };
  console.log(JSON.stringify(result, null, 2));
  process.exit(discrepancies.length ? 1 : 0);
} finally { await closePool(pool); }
