// Safe source preflight. Prints presence/metadata only; never prints secrets.
import { createClient } from "@supabase/supabase-js";
import { SOURCE_TABLES } from "./lib.js";

const url = process.env.MIGRATION_SOURCE_SUPABASE_URL || process.env.SUPABASE_URL || "";
const key = process.env.MIGRATION_SOURCE_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (!url || !key) {
  console.log(JSON.stringify({ status: "BLOCKED", reason: "source credentials missing", urlConfigured: Boolean(url), keyConfigured: Boolean(key) }, null, 2));
  process.exit(2);
}
let parsed;
try { parsed = new URL(url); } catch { console.error("BLOCKED: source URL invalid"); process.exit(2); }
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const result = { status: "PASS", projectHost: parsed.host, tables: {}, auth: null };
for (const table of SOURCE_TABLES.filter((x) => x.name !== "auth_users")) {
  const { count, error } = await supabase.from(table.name).select("*", { count: "exact", head: true });
  if (error) { result.status = "BLOCKED"; result.tables[table.name] = { accessible: false, error: error.message }; }
  else result.tables[table.name] = { accessible: true, rows: count };
}
const users = await supabase.auth.admin.listUsers({ page: 1, perPage: 1 });
if (users.error) { result.status = "BLOCKED"; result.auth = { accessible: false, error: users.error.message }; }
else result.auth = { accessible: true, sampleCount: users.data.users.length, total: users.data.total ?? null };
console.log(JSON.stringify(result, null, 2));
process.exit(result.status === "PASS" ? 0 : 1);
