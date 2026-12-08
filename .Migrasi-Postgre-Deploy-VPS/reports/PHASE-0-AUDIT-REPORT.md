# PHASE 0 — Repository & Infrastructure Audit Report

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Status: `PASS` (audit selesai; lihat catatan environment di bagian 8)
Tanggal: 2026-12-07
Agent: senior backend/db/devops audit

## 1. Commit & branch yang diperiksa

| Item | Nilai |
|---|---|
| Branch | `main` |
| HEAD | `8256765` — `test: expand application coverage` |
| Working tree | bersih (`git status --short --branch` → `## main...origin/main`) |
| Remote | `https://github.com/adityanurarif9-ai/FlexKas.git` |
| Node | `v26.13.0` |
| npm | `11.20.0` |

Commit terbaru: `8256765`, `50b1d60`, `635037e`, `7789494`, `9449d4f`.

## 2. Diagram arsitektur saat ini

```text
Browser / PWA (Vite static, vanilla JS, ESM)
  |  @supabase/supabase-js (browser, anon/publishable key)
  |  + Supabase Auth (email/password)
  |  + Supabase Postgres RPC (flex_snapshot, flex_save_wallet)
  |  + Supabase REST table access (flex_push_subscriptions, RLS)
  |  + fetch /api/* (Bearer access_token)
  v
Vercel serverless functions (api/*.js)
  |  @supabase/supabase-js (SERVICE_ROLE key)
  |  .from() queries + .rpc() claims
  v
Supabase managed Postgres
  - auth.users, auth.uid()
  - public.flex_* tables, RLS, security-definer functions, triggers
  - cron: vercel.json → GET /api/reminders (0 11 * * *, 18:00 Asia/Jakarta)
  - Web Push via web-push + VAPID
```

Poin kritis: frontend memakai **dua jalur** ke Supabase — SDK langsung (auth + rpc + tabel push) **dan** fungsi `/api/*` dengan Bearer token dari Supabase Auth. Keduanya harus diputus untuk decoupling.

## 3. Referensi Supabase per file/area

Lihat detail lengkap di `SUPABASE-DEPENDENCY-MAP.md`. Ringkas:

- `src/cloud.js` — auth (signInWithPassword, updateUser, getSession, signOut), rpc `flex_snapshot`/`flex_save_wallet`, wrapper `apiRequest` Bearer.
- `src/main.js:1096,1105,1143` — `cloud.auth.getSession/onAuthStateChange/signOut`.
- `src/recovery.js` + `src/recovery-page.js` — `resetPasswordForEmail`, `setSession`, `getUser`, `updateUser`, `signOut` (isolated Supabase client).
- `src/push-client.js` — **langsung** `client.from("flex_push_subscriptions").upsert/delete` (RLS).
- `server/push.js` — service-role client; `.from("flex_wallet"/"flex_profiles"/"flex_push_subscriptions")`; `.rpc("flex_claim_reminder")`; VAPID.
- `server/notifications.js` — `.from(...)`, `.rpc("flex_claim_push_test")`.
- `server/transaction-notifications.js` — `.from(...)`, `.rpc("flex_claim_transaction_notice")`.
- `scripts/setup-accounts.mjs`, `scripts/reset-password.mjs`, `scripts/link-recovery-emails.mjs` — service-role admin API.
- `scripts/check-env.mjs` — build gate untuk `VITE_SUPABASE_*`.

## 4. API contract inventory & caller frontend

| Method | Path | File | Auth | Caller |
|---|---|---|---|---|
| GET | `/api/notifications` | `api/notifications.js` | Bearer token Supabase | `src/main.js:1348` via `apiRequest` |
| POST | `/api/push-test` | `api/push-test.js` | Bearer, admin fakhri | `src/push-client.js:108` |
| POST | `/api/reminders` | `api/reminders.js` | Bearer, admin fakhri | `src/push-client.js:110` |
| GET | `/api/reminders` | `api/reminders.js` | `CRON_SECRET` Bearer (constant-time) | `vercel.json` cron |
| POST | `/api/transaction-notifications` | `api/transaction-notifications.js` | Bearer, admin fakhri | `src/main.js:147` saat save |

Detail di `API-ENDPOINT-INVENTORY.md`.

## 5. SQL schema/object inventory

Tiga file SQL aktual:
- `supabase/001_team_accounts.sql` (149 baris)
- `supabase/002_team_display_roles.sql` (label saja)
- `supabase/migrations/20261203125817_transaction_notifications.sql` (58 baris)

Objek: 8 tabel, 6 fungsi, 5 policy RLS, 1 trigger. Detail di `DATABASE-SCHEMA-INVENTORY.md`.

## 6. Data inventory & FK ke `auth.users`

FK ke `auth.users(id)`: `flex_profiles.user_id`, `flex_wallet.updated_by`, `flex_transaction_deliveries.user_id`.
FK ke `flex_profiles(user_id)`: `flex_push_subscriptions.user_id`, `flex_reminder_deliveries.user_id`, `flex_push_test_limits.user_id`.
`flex_wallet.state` = satu JSONB singleton (members[], transactions[], duesPeriods[], dsb).

## 7. Environment matrix (tanpa nilai secret)

| Variabel | Konsumen | Frontend-safe |
|---|---|---|
| `VITE_SUPABASE_URL` | browser | ya (URL) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | browser | ya (anon/publishable) |
| `VITE_VAPID_PUBLIC_KEY` | browser | ya (public) |
| `SUPABASE_URL` | backend/scripts | tidak |
| `SUPABASE_SERVICE_ROLE_KEY` | backend/scripts | tidak |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | backend | private |
| `VAPID_SUBJECT` | backend | tidak sensitif |
| `CRON_SECRET` | backend/cron | tidak |

`.env.local` **belum ada** di environment agent; `.local-data/` belum ada.

## 8. Baseline test / build

| Perintah | Hasil |
|---|---|
| `npm test` | **40 pass / 0 fail / 0 skip** (2 test memakai PGlite: `tests/database.mjs`, `tests/transaction-notifications.mjs`) |
| `npm run build` | **sukses** — 77 modul, `dist/` + `dist/sw.js` (21 file offline shell) |
| `npm audit` | belum dijalankan (lihat rekomendasi) |

## 9. Risiko utama

Lihat `SECURITY-RISK-REGISTER.md`. Ringkas: (a) frontend menulis tabel `flex_push_subscriptions` langsung via RLS; (b) service-role key di backend Vercel; (c) auth bergantung `auth.users`/`auth.uid()` yang tidak ada di PG mandiri; (d) refresh/access token Supabase tidak kompatibel Argon2id.

## 10. Rekomendasi urutan eksekusi

1. Phase 1: schema PostgreSQL murni + migration runner + DB module + integration test PG18 (tanpa `auth.*`).
2. Phase 2: backend Express + auth Argon2id + API client frontend + port push/reminder.
3. Phase 3: exporter Supabase + importer PG + reconciliation + parity test.

## 11. Catatan environment (blocker operasional)

- PostgreSQL 18.6 terpasang di `C:\Program Files\PostgreSQL\18`; service `postgresql-x64-18` **Running**; `127.0.0.1:5432` **accepting connections**.
- `psql`/`pg_isready` tidak ada di `PATH`; gunakan path penuh.
- **Kredensial DB belum tersedia** (tidak ada `.env.local`). Role `flexkas_app` / database `FlexKas` belum dapat diverifikasi dari environment agent. Ini memblokir Phase 1 *validasi live*, bukan penulisan kode/schema.

## 12. Acceptance criteria Phase 0

- [x] Semua penggunaan Supabase ditemukan (lihat dependency map).
- [x] Semua SQL dan migration telah dibaca.
- [x] Semua endpoint Vercel terpetakan ke caller.
- [x] Fitur dan business rules utama terdokumentasi.
- [x] Environment variable terinventarisasi tanpa membocorkan nilai.
- [x] `npm test` dan `npm run build` dijalankan.
- [x] Tidak ada perubahan production database/data pengguna.
- [ ] Owner menyetujui audit dan target design sebelum Phase 1. (menunggu owner)

**Status: `PASS`** untuk pekerjaan audit; persetujuan owner dicatat sebagai item terbuka.
