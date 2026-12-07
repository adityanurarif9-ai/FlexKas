import { closePool, createPool } from "../server/db/pool.js";
import { runMigrations } from "../server/db/migrate.js";

const pool = createPool();
try {
  const result = await runMigrations(pool);
  console.log(
    `Migration selesai. Diterapkan: ${result.applied.length}; dilewati: ${result.skipped.length}.`,
  );
  for (const name of result.applied) console.log(`+ ${name}`);
} finally {
  await closePool(pool);
}
