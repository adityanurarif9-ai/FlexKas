# Data Mapping Report — Phase 3

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Status: `BLOCKED` (tooling ready; real source export unavailable)
Tanggal: 2026-12-08

## Rule implemented

| Source | Target | Rule |
|---|---|---|
| `flex_profiles.user_id` from `auth.users.id` | `app_users.id` | preserve UUID when valid and unconflicted |
| `flex_profiles.member_key` | `app_users.member_key` | fixed roster; role never read from client/auth metadata |
| `flex_members.login_email` | `app_users.login_identifier` | trimmed/lowercased; auth email mismatch is a conflict |
| Supabase password material | — | never exported/copied |
| New target account | `password_hash=NULL`, reset required | owner-controlled activation only |
| Existing local account | unchanged password/status | SQL preserves nonzero local hash; UUID/member conflict aborts |
| Recovery email | `NULL` unless separately approved source exists | never invented |

Migration `0003_identity_mapping.sql` adds `migration_identity_map(source_user_id, target_user_id, member_key, mapping_status)`.

## Synthetic proof

`tests/migration-pipeline.mjs` (fake, not production data) verifies UUID preservation, reset-required state, preserved historical statuses, no event replay, idempotent rerun, and admin/viewer + CAS behavior on the standalone schema.

## Real mapping

`NOT RUN`: source credentials and live source profiles are unavailable. No real member, email, UUID, password state, or financial value is recorded here.
