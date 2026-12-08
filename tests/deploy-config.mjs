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
  assert.match(compose, /^  database:\n    internal: true$/m);
  assert.doesNotMatch(compose, /^\s*ports:/m, "no service may publish host ports behind Coolify");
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
});
