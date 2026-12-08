# SUPABASE DEPENDENCY MAP

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Semua lokasi pemakaian Supabase pada commit `8256765`, beserta pengganti pada infrastruktur mandiri.

## A. Frontend (browser bundle)

### `src/cloud.js`
| Baris | Pemakaian | Pengganti |
|---|---|---|
| 1 | `import { createClient }` | hapus; pakai `src/api-client.js` (fetch + cookie) |
| 3-4 | `import.meta.env.VITE_SUPABASE_URL/PUBLISHABLE_KEY` | `VITE_API_BASE` (opsional, default same-origin `/api`) |
| 6-14 | `createClient(...)` | hilangkan client; simpan state session in-memory |
| 35-40 | `auth.signInWithPassword` | `POST /api/auth/login` |
| 43-44 | `rpc("flex_snapshot")` | `GET /api/wallet/snapshot` (atau `GET /api/wallet`) |
| 54-57 | `rpc("flex_save_wallet")` | `PUT /api/wallet` (expected_revision) |
| 65-70 | `auth.signInWithPassword` + `auth.updateUser` | `POST /api/auth/change-password` |
| 74-84 | `auth.getSession` + Bearer header | cookie HttpOnly; `fetch` dengan `credentials: "include"` |

### `src/main.js`
| Baris | Pemakaian | Pengganti |
|---|---|---|
| 15-23 | import dari `./cloud.js` | import dari `./api-client.js` |
| 147 | `apiRequest("/api/transaction-notifications")` | `POST /api/transaction-notifications/process` |
| 1096 | `cloud.auth.getSession()` | `bootAccounts()` via `GET /api/auth/me` |
| 1105 | `cloud.auth.onAuthStateChange` | refresh token timer + visibility/`/api/auth/refresh` |
| 1143 | `cloud.auth.signOut()` | `POST /api/auth/logout` |
| 1348 | `apiRequest("/api/notifications","GET")` | `GET /api/notifications` |

### `src/recovery.js` / `src/recovery-page.js`
| Baris | Pemakaian | Pengganti |
|---|---|---|
| recovery.js 33-37 | `auth.resetPasswordForEmail` | `POST /api/auth/recovery/request` (selalu respons generik) |
| recovery.js 42-50 | `auth.setSession` + `auth.getUser` (token dari URL hash) | `POST /api/auth/recovery/verify` (token sekali pakai) |
| recovery.js 54-58 | `auth.updateUser({password})` | `POST /api/auth/recovery/complete` |
| recovery-page.js 1-26 | `createClient` sesi recovery | hapus client; panggil endpoint recovery |
| recovery-page.js 110 | `client.auth.signOut({scope:'local'})` | hapus; token server sudah sekali pakai |

### `src/push-client.js` (IMPORTANT — akses tabel langsung dari browser)
| Baris | Pemakaian | Pengganti |
|---|---|---|
| 1 | `apiRequest` dari `./cloud.js` | dari `./api-client.js` |
| 70-80 | `client.from("flex_push_subscriptions").upsert(...)` | `POST /api/push/subscriptions` |
| 98-101 | `client.from("flex_push_subscriptions").delete()...` | `DELETE /api/push/subscriptions` (endpoint milik sendiri) |

Catatan: saat ini identitas `user_id` yang dikirim browser bergantung RLS Supabase. Pengganti WAJIB mengambil user dari session server, bukan body.

## B. Backend (Vercel functions + `server/`)

### `server/push.js`
| Baris | Pemakaian | Pengganti |
|---|---|---|
| 1,13 | `createClient(url, service_role)` | `pool` `pg` (server/db/pool.js) |
| 29 | `db.auth.getUser(token)` | verifikasi access token sendiri (jose/HMAC) |
| 34-38 | `.from("flex_profiles").select(...).maybeSingle()` | SQL parameterized |
| 110-111 | `.from("flex_push_subscriptions").delete()` | SQL delete (cleanup 404/410) |
| 125-129 | `.from("flex_wallet")...single()` | SQL |
| 130 | `.from("flex_profiles").select(...)` | SQL |
| 164-168 | `.rpc("flex_claim_reminder")` | `claimReminder()` SQL (INSERT ... ON CONFLICT) |
| 175-180 | `.from("flex_reminder_deliveries").update()` | SQL update |

### `server/notifications.js`
| Baris | Pemakaian | Pengganti |
|---|---|---|
| 40-59 | `.from("flex_wallet"/"flex_reminder_deliveries"/"flex_push_test_limits"/"flex_transaction_events")` | SQL |
| 88-92 | `.from("flex_profiles").select().eq("member_key")` | SQL |
| 98 | `.rpc("flex_claim_push_test")` | `claimPushTest()` SQL |

### `server/transaction-notifications.js`
| Baris | Pemakaian | Pengganti |
|---|---|---|
| 7-16 | `.from("flex_transaction_events"/"flex_wallet"/"flex_profiles")` | SQL |
| 24-27 | `.from("flex_push_subscriptions")` | SQL |
| 31-34 | `.rpc("flex_claim_transaction_notice")` | `claimTransactionNotice()` SQL |
| 54-61 | `.from("flex_transaction_deliveries").update()` | SQL |

### `api/*.js`
Tipis; hanya merangkai `server/*`. Diganti oleh route Express di `server/routes/`.

## C. Scripts (owner/admin)

| File | Pemakaian | Pengganti |
|---|---|---|
| `scripts/setup-accounts.mjs` | `auth.admin.createUser` + insert `flex_profiles` | `scripts/create-accounts.mjs` (Argon2id + insert `app_users`) |
| `scripts/reset-password.mjs` | `auth.admin.updateUserById` | `scripts/reset-password.mjs` (reset Argon2id via DB) |
| `scripts/link-recovery-emails.mjs` | `auth.admin.getUserById/updateUserById` | mapping login identifier di `app_users` (tanpa Supabase Auth) |
| `scripts/check-env.mjs` | gate `VITE_SUPABASE_*` | gate `DATABASE_URL` backend + `VITE_*` tidak berisi secret |

## D. Build & config

| File | Pemakaian | Pengganti |
|---|---|---|
| `vercel.json` | cron `/api/reminders`, headers, output `dist` | cron Coolify/job internal + server Express; vercel.json dipertahankan selama migrasi |
| `.env.example` | `VITE_SUPABASE_*`, `SUPABASE_*` | `DATABASE_URL`, auth secret, VAPID; placeholder kosong |
| `package.json` deps | `@supabase/supabase-js` | hapus setelah gate Phase 2 lulus |

## E. Gate penghapusan Supabase (Phase 2)

Supabase boleh dihapus hanya bila:
1. Tidak ada `import`/panggilan SDK runtime di production code.
2. Auth, snapshot/save, password, inbox, subscription, reminder, transaction notice memakai API baru.
3. Semua test lulus.
4. Build produksi tidak meminta `VITE_SUPABASE_*`.
5. Runbook migrasi & rollback siap.

Setelah gate: `supabase/*.sql` dipertahankan sebagai riwayat (jangan hapus), dependency dihapus.

## F. Hasil pencarian akhir (untuk diverifikasi ulang setelah refactor)

Perintah:
```bash
rg -n "supabase|SUPABASE_|createClient|\.rpc\(|\.auth\." src server api scripts
```
Setiap hasil harus dijelaskan pada `SUPABASE-DECOUPLING-REPORT.md` (Phase 2).
