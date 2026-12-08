import { createApp } from "./app.js";
import { checkDatabase } from "./db/pool.js";
import { hashPassword } from "./auth/passwords.js";

const port = Number(process.env.PORT || 8787);
const app = createApp();
const pool = app.locals.pool;

const database = await checkDatabase(pool);
// Load the native hasher early so a missing binding fails at boot, not at login.
await hashPassword("startup-check");

app.listen(port, process.env.HOST || "0.0.0.0", () => {
  console.log(
    `FlexKas API di http://127.0.0.1:${port} (${database.database} / ${database.role} / PostgreSQL ${database.serverVersion})`,
  );
});