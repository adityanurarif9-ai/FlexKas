import { Pool } from "pg";

function boundedInt(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function poolConfigFromEnv(env = process.env) {
  const connectionString = String(env.DATABASE_URL || "").trim();
  if (!connectionString) {
    throw Object.assign(new Error("DATABASE_URL belum dikonfigurasi."), {
      status: 503,
    });
  }

  const config = {
    connectionString,
    max: boundedInt(env.DATABASE_POOL_MAX, 5, 1, 20),
    idleTimeoutMillis: boundedInt(env.DATABASE_IDLE_TIMEOUT_MS, 30000, 0, 300000),
    connectionTimeoutMillis: boundedInt(env.DATABASE_CONNECTION_TIMEOUT_MS, 5000, 100, 60000),
    statement_timeout: boundedInt(env.DATABASE_STATEMENT_TIMEOUT_MS, 30000, 100, 300000),
    application_name: env.DATABASE_APPLICATION_NAME || "flexkas-api",
    allowExitOnIdle: env.NODE_ENV !== "production",
  };

  if (String(env.DATABASE_SSL || "").toLowerCase() === "true") {
    config.ssl = {
      rejectUnauthorized:
        String(env.DATABASE_SSL_REJECT_UNAUTHORIZED || "true").toLowerCase() !== "false",
    };
  }

  return config;
}

export function createPool(env = process.env) {
  return new Pool(poolConfigFromEnv(env));
}

export async function query(pool, text, params = []) {
  return pool.query(text, params);
}

export async function checkDatabase(pool) {
  const result = await pool.query(
    "SELECT current_database() AS database_name, current_user AS connected_role, current_setting('server_version') AS server_version",
  );
  const row = result.rows[0] || {};
  return {
    ok: true,
    database: row.database_name,
    role: row.connected_role,
    serverVersion: row.server_version,
  };
}

export async function closePool(pool) {
  await pool.end();
}
