# DATABASE SCHEMA INVENTORY (Supabase source)

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Sumber: `supabase/001_team_accounts.sql`, `supabase/002_team_display_roles.sql`, `supabase/migrations/20261203125817_transaction_notifications.sql`.

## 1. Tabel

### `public.flex_members`
| Kolom | Tipe | Constraint |
|---|---|---|
| `member_key` | text | PK, CHECK in ('adit','rainer','kiandra','bima','fakhri') |
| `display_name` | text | NOT NULL |
| `login_email` | text | NOT NULL UNIQUE |
| `display_role` | text | NOT NULL |
| `access_role` | text | NOT NULL, CHECK in ('admin','viewer') |
| — | — | CHECK `flex_fixed_admin`: fakhri→admin, lainnya→viewer |

Seed 5 baris: Adit/Leader/viewer, Rainer/Wakil Leader/viewer, Kiandra/Keamanan/viewer, Bima/Kreatif/viewer, Fakhri/Bendahara/admin. `002` hanya update label display_role Kiandra/Bima.

### `public.flex_profiles`
| Kolom | Tipe | Constraint |
|---|---|---|
| `user_id` | uuid | PK, FK → `auth.users(id)` ON DELETE CASCADE |
| `member_key` | text | NOT NULL UNIQUE, FK → `flex_members(member_key)` |
| `created_at` | timestamptz | NOT NULL DEFAULT now() |

### `public.flex_wallet` (singleton)
| Kolom | Tipe | Constraint |
|---|---|---|
| `singleton` | boolean | PK, DEFAULT true, CHECK(singleton) |
| `state` | jsonb | NOT NULL |
| `revision` | bigint | NOT NULL DEFAULT 0 |
| `updated_at` | timestamptz | NOT NULL DEFAULT now() |
| `updated_by` | uuid | FK → `auth.users(id)` |

State awal (insert ... on conflict do nothing): `demo=false, teamRosterVersion=1, monthlyDues=5000, weeklyDues=5000, duesFrequency='weekly', openingBalance=0, duesPeriods=[2026 W1-W10 + 2027 W1-W53], selectedDuesPeriod='2026-W01', members=[5], transactions=[]`.

### `public.flex_push_subscriptions`
`id uuid PK default gen_random_uuid()`, `user_id uuid NOT NULL FK→flex_profiles(user_id) CASCADE`, `endpoint text NOT NULL UNIQUE CHECK(https host allowlist)`, `p256dh text CHECK(40..200)`, `auth text CHECK(16..100)`, `created_at timestamptz`.

### `public.flex_reminder_deliveries`
`user_id uuid FK→flex_profiles CASCADE`, `period_id text`, `day_jakarta date`, `status text CHECK in ('processing','sent','failed')`, `updated_at timestamptz`, **PK(user_id,period_id,day_jakarta)**.

### `public.flex_push_test_limits`
`user_id uuid PK FK→flex_profiles CASCADE`, `last_test_at timestamptz NOT NULL`.

### `public.flex_transaction_events`
`id uuid PK default gen_random_uuid()`, `wallet_revision bigint NOT NULL`, `kind text CHECK in ('income','expense')`, `transaction_ids text[] NOT NULL`, `created_at timestamptz`, **UNIQUE(wallet_revision,kind)**. Index `flex_transaction_events_recent(created_at desc)`.

### `public.flex_transaction_deliveries`
`event_id uuid FK→flex_transaction_events(id) CASCADE`, `user_id uuid FK→auth.users(id) CASCADE`, `status text CHECK in ('sending','sent','failed')`, `updated_at timestamptz`, **PK(event_id,user_id)**.

## 2. Fungsi

| Fungsi | Security | Isi |
|---|---|---|
| `flex_has_profile()` → bool | definer, `search_path=public,pg_temp` | exists profile untuk `auth.uid()` |
| `flex_is_admin()` → bool | definer | profile join member, fakhri & admin |
| `flex_snapshot()` → jsonb | definer | tolak bila tak ada profile (errcode 42501); return state+revision+updated_at+profile |
| `flex_save_wallet(p_state jsonb, p_expected_revision bigint)` → jsonb | definer | lihat aturan validasi |
| `flex_claim_reminder(p_user_id, p_period_id, p_day)` → bool | definer | INSERT ... ON CONFLICT ... WHERE failed atau processing>15 menit |
| `flex_claim_push_test(p_user_id)` → bool | definer | INSERT ... ON CONFLICT WHERE last_test_at < now()-60s |
| `flex_record_transaction_events()` TRIGGER | invoker, `search_path=''` | AFTER UPDATE OF state: diff transaksi baru per kind → insert events |
| `flex_claim_transaction_notice(p_event_id, p_user_id)` → bool | invoker | INSERT ... ON CONFLICT WHERE failed atau sending>1 menit |

## 3. Trigger

`flex_wallet_transaction_events` — AFTER UPDATE OF state ON `flex_wallet`, FOR EACH ROW, jalankan `flex_record_transaction_events()`. Menjamin event & simpan kas atomik.

## 4. RLS & Grants

| Tabel | RLS | anon/authenticated | service_role | Policy |
|---|---|---|---|---|
| flex_members | on | revoke all | all | — |
| flex_profiles | on | revoke all | all | — |
| flex_wallet | on | revoke all | all | — |
| flex_push_subscriptions | on | select,insert,update,delete | all | `flex_own_push` (user_id=auth.uid() AND flex_has_profile()) |
| flex_reminder_deliveries | on | revoke all | all | — |
| flex_push_test_limits | on | revoke all | all | — |
| flex_transaction_events | on | select only (authenticated) | all | `flex_team_transaction_events` select (flex_has_profile()) |
| flex_transaction_deliveries | on | revoke all | all | — |

`flex_has_profile()`,`flex_is_admin()`: execute hanya `authenticated`. `flex_snapshot()`,`flex_save_wallet()`: execute `authenticated`. `flex_claim_*`: execute hanya `service_role`.

## 5. Aturan validasi `flex_save_wallet()` (harus dipertahankan di PG mandiri)

1. Admin-only (`flex_is_admin()` → errcode 42501).
2. `SELECT revision ... FOR UPDATE` (row lock), bandingkan dengan `p_expected_revision` (errcode 40001 bila beda).
3. `p_state` object, ukuran ≤ 2.000.000 byte; `members`/`transactions`/`duesPeriods` harus array.
4. `members` tepat 5; `transactions` ≤ 20000; `duesPeriods` 1..1000.
5. Nama anggota (lowercase trim) tepat `{adit,bima,fakhri,kiandra,rainer}`; id unik & regex `^[A-Za-z0-9_-]{1,100}$`.
6. `duesFrequency='weekly'`; `weeklyDues` 1..1.000.000.000; `openingBalance` ≥ 0; total saldo awal ≤ 100.000.000.000.
7. `duesPeriods`: id unik, format `YYYY-Www`, week 1..53, start/end `YYYY-MM-DD`, start ≤ end.
8. `transactions`: id unik, regex id, type income/expense, amount 1..100.000.000.000, title 1..1000, note ≤5000, date `YYYY-MM-DD`.
9. Transaksi Iuran income: `memberId` ∈ member_ids, `duesPeriod` ∈ period_ids.
10. Saldo akhir (opening + Σ income − Σ expense) ≥ 0.
11. Update: `state=(p_state-'importSummary')||{demo:false,teamRosterVersion:1}`, revision+1, updated_at, updated_by.

## 6. Pemetaan ke PostgreSQL mandiri (target Phase 1)

| Supabase | Target | Perubahan |
|---|---|---|
| flex_members | `flex_members` | tanpa perubahan; seed 5 |
| flex_profiles.user_id → auth.users | `app_users` (+ mapping member) | ganti FK ke `app_users(id)` |
| flex_wallet.updated_by → auth.users | `flex_wallet.updated_by` → `app_users(id)` | FK baru |
| flex_push_subscriptions.user_id → flex_profiles | → `app_users(id)` | FK baru |
| flex_reminder_deliveries / flex_push_test_limits | sama | FK → `app_users(id)` |
| flex_transaction_events | sama | tanpa `auth.*` |
| flex_transaction_deliveries.user_id → auth.users | → `app_users(id)` | FK baru |
| `flex_has_profile()`,`flex_is_admin()` | dihapus (otorisasi di backend) | backend memutuskan dari session+DB |
| `flex_snapshot()`,`flex_save_wallet()` | service/repository backend + validasi SQL | actor dari session backend, bukan `auth.uid()` |
| `flex_claim_*` | repository functions (SQL) | tetap atomik |
| trigger events | dipertahankan sebagai trigger | tetap dalam transaksi save |
