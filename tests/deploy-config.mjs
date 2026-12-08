import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Static deployment guards. These catch the failure modes that only surface
// after `docker build`/`docker compose up`, which CI-less commits can miss.

const dockerfile = await readFile(new URL("../Dockerfile", import.meta.url), "utf8");
const compose = await readFile(new URL("../docker-compose.yml", import.meta.url), "utf8");
const nginx = await readFile(new URL("../docker/nginx.conf", import.meta.url), "utf8");

test("runtime image ships every directory the server imports", async () => {
  const serverImport = await readFile(
    new URL("../server/services/push.js", import.meta.url),
    "utf8",
  );
  assert.match(serverImport, /from "\.\.\/\.\.\/src\//);

  // Narrow to the final `runtime` stage only.
  const runtimeStage = dockerfile.slice(dockerfile.indexOf("AS runtime"));
  const nextStage = runtimeStage.indexOf("FROM ");
  const runtime = nextStage < 0 ? runtimeStage : runtimeStage.slice(0, nextStage);

  assert.match(runtime, /^COPY src \.\/src$/m, "runtime must COPY src/ for server imports");
  assert.match(runtime, /^COPY server \.\/server$/m);
  assert.match(runtime, /^COPY database \.\/database$/m);
  assert.match(runtime, /^COPY scripts\/migrate-db\.mjs/m);
  // Account provisioning must exist inside the image; it cannot be run from
  // the host because the runtime stage has no host bind mount of the repo.
  assert.match(runtime, /^COPY scripts\/create-accounts\.mjs/m);
  assert.match(runtime, /^COPY scripts\/reset-password\.mjs/m);
  // The team account replacement must also be runnable via `docker exec`.
  assert.match(runtime, /^COPY scripts\/replace-accounts\.mjs/m);
  assert.match(runtime, /^COPY server \.\/server$/m, "roster module must be in the image");
  assert.match(
    runtime,
    /chown -R node:node \/app\/\.local-data/,
    "the non-root API user must own .local-data to write 0600 credential files",
  );
});

test("web image builds the Vite bundle and serves it through nginx", () => {
  const webStage = dockerfile.slice(dockerfile.indexOf("AS web"));
  assert.match(webStage, /COPY --from=build \/app\/dist \/usr\/share\/nginx\/html/);
  assert.match(webStage, /COPY docker\/nginx\.conf \/etc\/nginx\/conf\.d\/default\.conf/);
  assert.match(nginx, /root \/usr\/share\/nginx\/html;/);
  assert.match(nginx, /location \/api\/ \{\s*\n\s*proxy_pass http:\/\/api:8787;/);
  assert.match(nginx, /try_files \$uri \$uri\/ \/index\.html;/);
});

test("compose keeps PostgreSQL private and persistent", () => {
  const postgres = compose.slice(compose.indexOf("  postgres:"), compose.indexOf("  migrate:"));
  assert.doesNotMatch(postgres, /^\s*ports:/m, "PostgreSQL must not publish host ports");
  assert.match(postgres, /flexkas-postgres:\/var\/lib\/postgresql/);
  assert.match(postgres, /^      - database$/m, "PostgreSQL joins the internal database network");
  assert.doesNotMatch(postgres, /^\s*-\s*\.\/docker\/postgres-init/m, "no host bind mount of init SQL");
  assert.match(postgres, /dockerfile: docker\/postgres\.Dockerfile/);
  assert.match(compose, /^  database:\n    internal: true$/m);
  assert.doesNotMatch(compose, /^\s*ports:/m, "no service may publish host ports behind Coolify");
});

test("postgres image bakes in the role provisioning script", async () => {
  const postgresDockerfile = await readFile(
    new URL("../docker/postgres.Dockerfile", import.meta.url),
    "utf8",
  );
  assert.match(postgresDockerfile, /^FROM postgres:18\.7-bookworm$/m);
  assert.match(
    postgresDockerfile,
    /^COPY docker\/postgres-init\/01-flexkas-roles\.sql \/docker-entrypoint-initdb\.d\/01-flexkas-roles\.sql$/m,
  );
  const rolesSql = await readFile(
    new URL("../docker/postgres-init/01-flexkas-roles.sql", import.meta.url),
    "utf8",
  );
  // \getenv is what lets the entrypoint read the compose-provided passwords
  // instead of relying on (unsupported) ${VAR} expansion inside SQL.
  for (const line of [
    "\\getenv owner_password FLEXKAS_OWNER_PASSWORD",
    "\\getenv migrator_password FLEXKAS_MIGRATOR_PASSWORD",
    "\\getenv api_password FLEXKAS_API_PASSWORD",
    "\\getenv backup_password FLEXKAS_BACKUP_PASSWORD",
  ]) {
    assert.ok(rolesSql.includes(line), `missing: ${line}`);
  }
  assert.ok(!rolesSql.includes("${"), "SQL must not rely on shell-style ${VAR} expansion");
});

test("compose wires health-gated startup and automatic restarts", () => {
  assert.match(compose, /restart: unless-stopped/);
  assert.match(compose, /service_completed_successfully/);
  assert.match(compose, /service_healthy/);
  assert.match(compose, /healthcheck:/);
});

test("compose uses separated runtime and owner roles", () => {
  assert.match(compose, /DATABASE_URL: postgresql:\/\/flexkas_migrator:/);
  assert.match(compose, /DATABASE_URL: postgresql:\/\/flexkas_api:/);
  assert.doesNotMatch(
    compose,
    /DATABASE_URL: postgresql:\/\/flexkas_(bootstrap|owner):/,
    "API must never connect with the owner/bootstrap role",
  );
});

test("production env stays hardened", () => {
  // Secure session cookies require NODE_ENV=production on the API service.
  const api = compose.slice(compose.indexOf("  api:"), compose.indexOf("  web:"));
  assert.match(api, /NODE_ENV: production/);
  assert.match(compose, /APP_ORIGIN: \$\{APP_ORIGIN:\?/);

  // The VAPID private key must never reach a frontend build stage.
  const webStage = dockerfile.slice(dockerfile.indexOf("AS build"));
  assert.doesNotMatch(webStage, /VAPID_PRIVATE_KEY/);
  const web = compose.slice(compose.indexOf("  web:"));
  assert.doesNotMatch(web, /VAPID_PRIVATE_KEY/);
  assert.doesNotMatch(dockerfile, /COPY \.env/);

  // Vite only inlines VITE_* build args, so the web build must map the public
  // VAPID key into VITE_VAPID_PUBLIC_KEY while keeping the private key out.
  assert.match(web, /VITE_VAPID_PUBLIC_KEY:/);
  assert.match(web, /VITE_API_BASE_URL: ""/);
  assert.match(dockerfile, /^ARG VITE_VAPID_PUBLIC_KEY=$/m);
});

test("compose avoids non-portable nested variable interpolation", () => {
  // ${A:-${B}} breaks under Coolify's env_file interpolation: DATABASE_URL and
  // APP_ORIGINS must stay single-level so the resolved .env is predictable.
  const active = compose
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
  assert.doesNotMatch(active, /\$\{[A-Z_]+:-[^}]*\$\{/);
});
