// Safe restore rehearsal. Requires an isolated empty PostgreSQL database.
import { spawn } from "node:child_process";
import { access, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { Client } from "pg";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const file = path.resolve(String(args.file || ""));
const target = String(args.target || "");
const expectedDatabase = String(args["expected-database"] || "");
const pgRestore = String(args["pg-restore"] || process.env.PG_RESTORE || "pg_restore");
const started = Date.now();
if (!file || !target || !expectedDatabase || args["allow-empty"] !== "true") {
  console.error("BLOCKED: require --file=backup.dump --target=isolated-url --expected-database=name --allow-empty=true");
  process.exit(2);
}
let parsed;
try { parsed = new URL(target); } catch { console.error("BLOCKED: target URL invalid"); process.exit(2); }
if (parsed.pathname.slice(1) !== expectedDatabase || /flexkas|production|supabase/i.test(expectedDatabase)) {
  console.error("BLOCKED: target database identity unsafe"); process.exit(2);
}
await access(file);
const bytes = (await stat(file)).size;
const hash = createHash("sha256");
await new Promise((resolve, reject) => { const stream = createReadStream(file); stream.on("data", (chunk) => hash.update(chunk)); stream.on("end", resolve); stream.on("error", reject); });
const sha256 = hash.digest("hex");
const client = new Client({ connectionString: target });
try {
  await client.connect();
  const identity = (await client.query("select current_database() database, current_user role, current_setting('server_version') version")).rows[0];
  if (identity.database !== expectedDatabase) throw new Error("target current_database berbeda");
  const before = await client.query("select count(*)::int count from pg_class where relnamespace='public'::regnamespace and relkind='r'");
  if (before.rows[0].count !== 0) throw new Error("target bukan database kosong");
  await client.end();
  await new Promise((resolve, reject) => {
    const child = spawn(pgRestore, ["--exit-on-error", "--no-owner", "--no-privileges", "--dbname", target, file], { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = ""; child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject); child.on("close", (code) => code === 0 ? resolve() : reject(new Error(`pg_restore exit ${code}: ${stderr.replace(/:[^@\s]*@/g, ":***@")}`)));
  });
  await client.connect();
  const tables = (await client.query("select count(*)::int count from pg_class where relnamespace='public'::regnamespace and relkind='r'")).rows[0].count;
  const rows = (await client.query("select coalesce(sum(n_live_tup),0)::bigint count from pg_stat_user_tables")).rows[0].count;
  const result = { status: "PASS", file, bytes, sha256, targetDatabase: identity.database, role: identity.role, serverVersion: identity.version, tables, rows: String(rows), rpo: "backup point-in-time represented by dump timestamp", rtoMs: Date.now() - started };
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(JSON.stringify({ status: "BLOCKED", file, bytes, sha256, targetDatabase: expectedDatabase, error: error.message, rtoMs: Date.now() - started }, null, 2));
  process.exitCode = 2;
} finally { await client.end().catch(() => {}); }
