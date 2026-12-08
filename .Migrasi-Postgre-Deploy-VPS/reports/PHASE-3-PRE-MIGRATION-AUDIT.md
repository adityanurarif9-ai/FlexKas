# PHASE 3 — Pre-Migration Safety Audit

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Status: `BLOCKED`
Tanggal: 2026-12-08

## Scope

Phase 3 tooling and local target audit only. No Supabase production write, frontend cutover, deployment, or production configuration change was made.

## Git baseline

- Branch: `main`
- Baseline HEAD: `ef1d6fb feat(api): add standalone auth and postgres backend`
- Working tree was clean before Phase 3 changes.

## Source Supabase

| Check | Status | Evidence |
|---|---|---|
| Migration source URL configured | `BLOCKED` | `MIGRATION_SOURCE_SUPABASE_URL`, `SUPABASE_URL` absent locally. |
| Service-role key configured | `BLOCKED` | `MIGRATION_SOURCE_SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` absent locally. |
| Read access to app tables | `NOT RUN` | Requires source credential. |
| Minimal `auth.users` identity access | `NOT RUN` | Requires source credential. |
| Source inventory/counts/migrations | `NOT RUN` | Source cannot be queried. Repository SQL inventory is not proof of live production state. |
| Snapshot consistency | `BLOCKED` | PostgREST export is per-query. Final run requires owner-approved write freeze unless direct read-only PostgreSQL snapshot becomes available. |

No secret value was read, printed, or committed.

## Target PostgreSQL

| Check | Result |
|---|---|
| Database | `FlexKas` |
| Host/port | `127.0.0.1:5432` |
| Role | `flexkas_app` |
| PostgreSQL | `18.6` |
| Runtime role privilege | login only; `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE` |
| Database owner | `flexkas_app` |
| Applied migrations | `0001_initial_schema.sql`, `0002_auth_accounts.sql`; Phase 3 `0003` applied after tooling test |
| Members/admin | 5 members; exactly 1 admin |
| App users | 5 local active accounts |
| Wallet | singleton, revision 1, 0 transactions, 63 dues periods, 5 members |
| Notification rows | 1 reminder; 0 subscriptions, test limits, events, deliveries |

Target contains development data. It was not reset, truncated, or imported into.

## Rehearsal limitation

`flexkas_app` has no `CREATEDB`; host access is restricted to `FlexKas`. Connecting with this role to `postgres` and `FlexKas_Migration_Rehearsal` is rejected by `pg_hba.conf`. Owner/admin action is required before a real PostgreSQL 18 rehearsal.

## Result

Tooling work may continue. Real export/import/reconciliation/restore remain `BLOCKED` until source credentials and separate rehearsal database are supplied.
