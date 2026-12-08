import { createApp } from "./app.js";
import { checkDatabase, closePool } from "./db/pool.js";
import { hashPassword } from "./auth/passwords.js";

const port = Number(process.env.PORT || 8787);
const app = createApp();
const pool = app.locals.pool;

const database = await checkDatabase(pool);
// Load the native hasher early so a missing binding fails at boot, not at login.
await hashPassword("startup-check");

const server = app.listen(port, process.env.HOST || "0.0.0.0", () => {
  console.log(
    `FlexKas API di http://127.0.0.1:${port} (${database.database} / ${database.role} / PostgreSQL ${database.serverVersion})`,
  );
});

let shuttingDown = false;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Menerima ${signal}; menghentikan API dengan aman.`);

    const timeout = setTimeout(() => {
      console.error("Batas waktu shutdown tercapai.");
      process.exit(1);
    }, 10_000);
    timeout.unref();

    server.close(async (error) => {
      try {
        await closePool(pool);
        if (error) {
          console.error("API shutdown error:", error.message);
          process.exitCode = 1;
        }
      } catch (poolError) {
        console.error("Database pool shutdown error:", poolError.message);
        process.exitCode = 1;
      } finally {
        clearTimeout(timeout);
      }
    });
    server.closeIdleConnections?.();
  });
}
