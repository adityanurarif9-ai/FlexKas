import path from "node:path";
import { loadExport, summarizeExport, validateWalletState, buildMapping } from "./lib.js";

const dir = process.argv[2] || process.env.MIGRATION_EXPORT_DIR || ".local-data/migration/export";
try {
  const { manifest, data } = await loadExport(path.resolve(dir));
  const summary = summarizeExport(data);
  const errors = [...summary.mappingProblems, ...summary.walletProblems];
  if (summary.members !== 5 || JSON.stringify(summary.memberKeys) !== JSON.stringify(["adit", "bima", "fakhri", "kiandra", "rainer"])) errors.push("source roster bukan tepat 5 anggota");
  if (summary.admins.length !== 1 || summary.admins[0] !== "fakhri") errors.push("source admin bukan hanya fakhri");
  if (summary.walletRows !== 1) errors.push("source wallet bukan singleton");
  console.log(JSON.stringify({ formatVersion: manifest.formatVersion, exportedAt: manifest.exportedAt, snapshotConsistent: manifest.snapshotConsistent, summary }, null, 2));
  if (errors.length) { console.error(`BLOCKED: ${errors.length} masalah validasi export.`); process.exit(1); }
  console.log("PASS: export checksum, identity, wallet, dan financial shape valid.");
} catch (error) {
  console.error(`BLOCKED: ${error.message}`);
  process.exit(1);
}
