# TARGET DATABASE INVENTORY — Phase 3

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Status: `PASS` for inspection only
Tanggal: 2026-12-08

Sensitive data, password hashes, login addresses, push endpoints/keys, and financial nominal details omitted.

| Check | Result |
|---|---|
| Database / role / server | `FlexKas` / `flexkas_app` / PostgreSQL 18.6 |
| Runtime role | non-superuser, no create DB/role |
| Applied schema | `0001_initial_schema.sql`, `0002_auth_accounts.sql`, `0003_identity_mapping.sql` |
| `flex_members` | 5 |
| Admins | exactly 1 (`fakhri`) |
| `app_users` | 5 active local accounts |
| `flex_wallet` | 1 singleton; revision 1; 5 state members; 63 dues periods; 0 transactions |
| `flex_push_subscriptions` | 0 |
| `flex_reminder_deliveries` | 1 |
| `flex_push_test_limits` | 0 |
| `flex_transaction_events` | 0 |
| `flex_transaction_deliveries` | 0 |

Existing dev state is deliberately preserved. Importer will stop on UUID/member or divergent wallet conflict; it does not silently overwrite local account passwords or wallet data.
