// Logical backup of the target database via pg_dump -Fc. Writes artifact +
// checksum into a private directory (gits-ignored by default). Never prints the
// DATABASE_URL. Read-only against the source database.
import { spawn } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import path from "node:path";

const databaseUrl = process.env.MIGRATION_TARGET_DATABASE_URL || process.env.DATABASE_URL || "";
if (!databaseUrl) { console.error("BLOCKED: DATABASE_URL belum disetel."); process.exit(2); }
const pgDump = process.env.PG_DUMP || "C:/Program Files/PostgreSQL/18/bin/pg_dump.exe";
const outDir = path.resolve(process.env.MIGRATION_BACKUP_DIR || ".local-data/migration/backups");
await mkdir(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dbName = new URL(databaseUrl).pathname.slice(1) || "database";
const file = path.join(outDir, `${dbName}-${stamp}.dump`);

await new Promise((resolve, reject) => {
  const child = spawn(pgDump, ["-Fc", "--no-owner", "--no-privileges", "--dbname", databaseUrl, "-f", file], { env: process.env, stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (d) => { stderr += d.toString(); });
  child.on("error", reject);
  child.on("close", (code) => code === 0 ? resolve() : reject(new Error(`pg_dump exit ${code}: ${stderr.replace(/:[^@\s]*@/g, ":***@")}`)));
});

const { size } = await stat(file);
const hash = createHash("sha256");
await new Promise((resolve, reject) => { const s = createReadStream(file); s.on("data", (d) => hash.update(d)); s.on("end", resolve); s.on("error", reject); });
console.log(JSON.stringify({ database: dbName, file, bytes: size, sha256: hash.digest("hex"), createdAt: new Date().toISOString() }, null, 2));
