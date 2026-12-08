import { loadEnv } from "vite";
const env = loadEnv("production", process.cwd(), "");
for (const name of [
  "VITE_SUPABASE_SERVICE_ROLE_KEY",
  "VITE_VAPID_PRIVATE_KEY",
  "VITE_CRON_SECRET",
])
  if (env[name])
    throw new Error(
      `${name} tidak boleh ada. Gunakan nama backend tanpa awalan VITE_.`,
    );
// Standalone frontend uses same-origin cookie API. Legacy Supabase variables are ignored.
