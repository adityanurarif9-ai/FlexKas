# VPS Deployment Readiness

Target: Ubuntu 24.04, 4 GB RAM / 2 vCPU, Coolify + Docker Compose, PostgreSQL 18,
domain `https://flexkas.flexbox.web.id`.

Status: **CODE-READY, OWNER ACTIONS PENDING** (see below).

## Audit result — blockers found and fixed

1. **API container could not boot.** `server/routes/auth.js`,
   `server/services/push.js`, `server/services/notifications.js`, and
   `server/services/transaction-notifications.js` import shared modules from
   `src/`. The `runtime` Docker stage only copied `server/`, `database/`, and
   `scripts/migrate-db.mjs`, so Node failed at import with
   `ERR_MODULE_NOT_FOUND`. The runtime stage now copies `src/` as well.
   Guarded by `tests/deploy-config.mjs`.
2. **Nginx body limit too small.** Express accepts 3 MB JSON wallet snapshots,
   but nginx's default `client_max_body_size` is 1 MB, so large saves/imports
   would 413 before reaching the API. Set to `3m`.
3. **Proxy hop count.** The production chain is browser -> Coolify/Traefik ->
   nginx -> Express. `trust proxy` was `1`, which resolves `req.ip` to the
   proxy, collapsing per-client rate limits. Now `TRUST_PROXY` with default `2`.
4. **`X-Forwarded-Proto` could be empty.** Nginx now forwards the upstream value
   with a `$scheme` fallback, keeping Secure-cookie and CSRF origin checks
   correct.
5. **VAPID public key mismatch.** The frontend build only received
   `VITE_VAPID_PUBLIC_KEY`; compose now derives it from `VAPID_PUBLIC_KEY` so one
   value configures both the API and the Web Push subscription key.
6. **Repeated bootstrap overwrote passwords.** `scripts/create-accounts.mjs`
   regenerated and overwrote existing passwords on every run. It now skips
   accounts that already have a password unless `--rotate <member>` is passed,
   and never prints passwords (writes a 0600 file under `.local-data/`).
7. **`reset-password.mjs` printed the password to stdout.** It now writes the
   new password to a 0600 file instead, so deployment logs stay clean.

## Configuration now in place

- **Build is automatic:** Vite bundle is built inside the `web` Docker stage and
  copied into nginx; no host-side build step required.
- **Routing:** nginx serves `/` from `dist/` and proxies `/api/` to
  `http://api:8787`. HTML, `sw.js`, and `manifest.webmanifest` are `no-cache`;
  hashed `/assets/` are immutable.
- **Database:** `postgres:18.7-bookworm`, persistent named volume on
  `/var/lib/postgresql`, no published port, `database` network is `internal`.
- **Role separation** (`docker/postgres-init/01-flexkas-roles.sql`):
  - `flexkas_bootstrap` — container superuser, init only.
  - `flexkas_owner` — owns the database.
  - `flexkas_migrator` — owns `public`, runs migrations.
  - `flexkas_api` — runtime DML only (no `CREATE`).
  - `flexkas_backup` — `pg_read_all_data`, for `pg_dump`.
- **Migrations:** one-shot `migrate` service with advisory lock + checksums;
  `api` waits for `service_completed_successfully`.
- **Health checks:** PostgreSQL `pg_isready`; API `/api/health/ready`; web
  `/healthz`.
- **Restarts:** `postgres`, `api`, `web` use `restart: unless-stopped`.
- **Standalone data path:** no Supabase runtime dependency. Web Push uses
  `web-push` + VAPID keys from the API container.
- **Cookies:** `HttpOnly`, `SameSite=Lax`, `Secure` whenever `NODE_ENV=production`.
- **APP_ORIGIN:** required by compose and used for recovery links and the
  mutation Origin allowlist; `https://flexkas.flexbox.web.id` is also a built-in
  default origin.

## Local validation performed (2026-12-09)

| Check | Result |
|---|---|
| `npm test` | 60 pass, 1 skipped (live DB), 0 fail |
| `npm run test:db` (local PostgreSQL 18) | pass |
| `npm run build` | pass (Vite + SW + icons) |
| `docker compose config` | pass (with validation env) |
| `tests/deploy-config.mjs` | pass (runtime `src/`, nginx, private DB, roles) |

Docker image builds were **not** executed here: the local Docker daemon was not
running. `postgres:18.7-bookworm` and `nginx:1.30.8-alpine` tags were confirmed
to exist on Docker Hub.

## Owner actions still required (not done by code)

1. **Coolify production environment** — create it (staging is untouched).
2. **Secrets in Coolify** (values only in Coolify, never in Git). Generate with
   `openssl rand -hex 32`:
   `POSTGRES_ADMIN_PASSWORD`, `FLEXKAS_OWNER_PASSWORD`,
   `FLEXKAS_MIGRATOR_PASSWORD`, `FLEXKAS_API_PASSWORD`,
   `FLEXKAS_BACKUP_PASSWORD`.
3. **App environment:** `APP_ORIGIN=https://flexkas.flexbox.web.id`
   (optionally `APP_ORIGINS`), `TRUST_PROXY=2`.
4. **Domain binding:** add `https://flexkas.flexbox.web.id` as the domain on the
   **web** service (internal port 80) in Coolify. Coolify joins its proxy to the
   stack network automatically; do not publish a host port.
5. **Push (optional):** set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
   `VAPID_SUBJECT`. The web build reads the public key from `VAPID_PUBLIC_KEY`.
6. **Recovery (optional):** set `RECOVERY_DELIVERY_URL` (email gateway) or accept
   the pending/recovery-manual status.
7. **Scheduler (last):** set a `CRON_SECRET` of >= 32 chars and call
   `GET /api/internal/jobs/reminders` with `Authorization: Bearer <secret>`.
   Leave empty until accounts and recipients are approved; the route then
   refuses all calls.
8. **Account bootstrap:** after the first successful deploy and DB health,
   run `npm run setup:accounts` **once** inside the API container (or locally
   against the production DB) and distribute the generated file over a secure
   channel, then delete it. Do not re-run without `--rotate`.
9. **COOLIFY_API_TOKEN:** only needed for Coolify API automation. This stack does
   not require it at runtime.

## Backup / restore

The repository ships `scripts/migration/backup-target.mjs` (`pg_dump -Fc` +
SHA-256) and `scripts/migration/verify-restore.mjs` (restores into an isolated
empty database and refuses production-like names). For production use the
`flexkas_backup` role:

```bash
# Backup (inside the postgres container)
pg_dump -U flexkas_backup -d flexkas -Fc -f /tmp/flexkas-$(date +%F).dump

# Restore rehearsal into an isolated empty DB, then compare row counts
# before ever touching production.
```

Keep encrypted off-host copies with a retention policy and rehearse a restore
before go-live.

## Not changed

DNS, VPS configuration, Coolify staging, existing databases/volumes, and any
production account were untouched. No migrations were run against production.