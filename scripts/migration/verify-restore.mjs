// Restore rehearsal wrapper. Requires pg_restore/pg_dump installed and a
// separately-created database. Never overwrites an existing database.
import { spawn } from "node:child_process";
import { access, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k,v]=a.replace(/^--/,'').split('='); return [k,v ?? true]; }));
const file = path.resolve(String(args.file || ""));
const target = String(args.target || "");
if (!file || !target) { console.error("Usage: node scripts/migration/verify-restore.mjs --file=backup.dump --target=postgresql://..."); process.exit(2); }
await access(file);
const size = (await stat(file)).size;
const hash = createHash("sha256");
const { createReadStream } = await import("node:fs");
await new Promise((resolve,reject) => { const s=createReadStream(file); s.on("data", d=>hash.update(d)); s.on("end",resolve); s.on("error",reject); });
console.log(JSON.stringify({ file, bytes:size, sha256:hash.digest("hex"), targetDatabase:new URL(target).pathname.slice(1), note:"pg_restore is intentionally not run against unknown/existing database automatically" }, null, 2));
console.error("BLOCKED: owner must create empty restore database and explicitly run pg_restore after backup verification.");
process.exit(2);
