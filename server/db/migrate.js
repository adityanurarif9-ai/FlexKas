import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { withTransaction } from "./transaction.js";

const DEFAULT_MIGRATIONS_DIR = new URL("../../database/migrations/", import.meta.url);
const MIGRATION_LOCK_KEY = 912773001;

export function migrationChecksum(sql) {
  return createHash("sha256").update(sql).digest("hex");
}

async function loadMigrations(migrationsDir) {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  if (!names.length) throw new Error("Tidak ada migration SQL ditemukan.");

  return Promise.all(
    names.map(async (name) => {
      const sql = await readFile(new URL(name, migrationsDir), "utf8");
      return { name, sql, checksum: migrationChecksum(sql) };
    }),
  );
}

export async function runMigrations(pool, migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  const migrations = await loadMigrations(migrationsDir);
  const applied = [];
  const skipped = [];

  await withTransaction(pool, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [MIGRATION_LOCK_KEY]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        name text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);

    const existing = await client.query(
      "SELECT name, checksum FROM public.schema_migrations ORDER BY name",
    );
    const appliedByName = new Map(existing.rows.map((row) => [row.name, row.checksum]));

    for (const migration of migrations) {
      const recorded = appliedByName.get(migration.name);
      if (recorded) {
        if (recorded !== migration.checksum) {
          throw new Error(
            `Checksum migration ${migration.name} berubah setelah diterapkan. Buat migration baru.`,
          );
        }
        skipped.push(migration.name);
        continue;
      }

      await client.query(migration.sql);
      await client.query(
        "INSERT INTO public.schema_migrations(name, checksum) VALUES ($1, $2)",
        [migration.name, migration.checksum],
      );
      applied.push(migration.name);
    }
  });

  return { applied, skipped };
}
