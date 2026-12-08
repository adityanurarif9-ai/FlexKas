// Read-only Supabase export. Uses the service-role key only for SELECTs via
// PostgREST + auth.admin.listUsers (minimal identity fields, never token/hash
// fields). Output goes to a private, git-ignored directory by default.
//
// IMPORTANT: PostgREST reads per query, so this is NOT a snapshot-consistent
// export. For the final export, freeze writes on the source during the run
// (see README in this folder). Manifest records snapshotConsistent:false.

import { createClient } from "@supabase/supabase-js";
import { mkdir, readdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { SOURCE_TABLES, canonical, sha256, sortRows } from "./lib.js";

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v ?? true];
}));
const url = process.env.MIGRATION_SOURCE_SUPABASE_URL || process.env.SUPABASE_URL || "";
const key = process.env.MIGRATION_SOURCE_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (!url || !key) {
  console.error("BLOCKED: MIGRATION_SOURCE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum disetel.");
  process.exit(2);
}
const outDir = String(args.out || process.env.MIGRATION_EXPORT_DIR || ".local-data/migration/export");
if (args.apply && args["write-frozen"] !== "true") {
  console.error("BLOCKED: final export requires --write-frozen=true");
  process.exit(2);
}
try {
  await access(path.join(outDir, "manifest.json"));
  if (!args.force) { console.error(`Export sudah ada di ${outDir}. Pakai --force untuk menimpa.`); process.exit(2); }
} catch { /* belum ada */ }

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const PAGE = 1000;
const tables = {};

async function readTable(table) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table.name).select("*").range(from, from + PAGE - 1);
    if (error) throw new Error(`baca ${table.name} gagal: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return sortRows(rows, table.orderBy);
}

async function readAuthUsers() {
  const rows = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw new Error(`baca auth.users gagal: ${error.message}`);
    for (const user of data.users) {
      rows.push({
        id: user.id,
        email: user.email ?? null,
        email_confirmed_at: user.email_confirmed_at ?? null,
        disabled_at: user.disabled_at ?? null,
        banned_until: user.banned_until ?? null,
      });
    }
    if (data.users.length < PAGE) break;
  }
  return sortRows(rows, ["id"]);
}

await mkdir(outDir, { recursive: true });
for (const table of SOURCE_TABLES) {
  const rows = table.name === "auth_users" ? await readAuthUsers() : await readTable(table);
  const text = table.file.endsWith(".jsonl")
    ? rows.map((r) => canonical(r)).join("\n") + (rows.length ? "\n" : "")
    : canonical(rows);
  await writeFile(path.join(outDir, table.file), text, "utf8");
  tables[table.name] = { rows: rows.length, sha256: sha256(text) };
  console.log(`${table.name}: ${rows.length} baris`);
}

const sourceSchemaFiles = (await readdir("supabase", { recursive: true }))
  .filter((name) => String(name).endsWith(".sql")).map(String).sort();

const manifest = {
  formatVersion: 1,
  source: "supabase-flexkas",
  exportedAt: new Date().toISOString(),
  snapshotConsistent: false,
  snapshotNote: "PostgREST per-query reads; freeze source writes for final export. Auth: minimal identity fields only.",
  sourceSchemaFiles,
  tables,
};
await writeFile(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(`Manifest ditulis ke ${outDir}/manifest.json`);
