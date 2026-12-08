# VPS Deployment Readiness

Status: **NEEDS MANUAL ACTION**

- API internal port: `8787`; bind: `0.0.0.0`.
- Frontend internal port: `80` in nginx service.
- PostgreSQL: private network only; no public port mapping; persistent volume.
- API and DB healthchecks: configured.
- Runtime image: production dependencies only; build separated.
- Resource recommendation: API 0.5 CPU / 512 MB, frontend 0.25 CPU / 128 MB, PostgreSQL 1 CPU / 1.5 GB; leave host headroom.
- Backend DB role: compose default owner is not least privilege. Create separate runtime role manually before deployment.
- Coolify proxy route: `/` frontend, `/api` API. Not tested.
- Backup: `pg_dump -Fc`, encrypted off-host retention, periodic restore rehearsal. Not run.
- Remote commands and VPS changes: NOT RUN.
