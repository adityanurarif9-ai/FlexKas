# PHASE 2 — Backend API, Auth & Supabase Decoupling

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Status: `PASS` (backend selesai & teruji live; **frontend sengaja belum dipindah** — lihat §7)
Tanggal: 2026-12-08

## 1. Yang dibangun

Backend mandiri Node.js/Express di atas PostgreSQL 18. Tidak memakai Supabase SDK, `auth.*`, RLS, atau service-role key.

| Area | File |
|---|---|
| App + middleware keamanan | `server/app.js` |
| Entry server | `server/index.js` |
| Pool / transaksi | `server/db/pool.js`, `server/db/transaction.js` |
| Migration runner | `server/db/migrate.js` |
| Repository akun & sesi | `server/db/users.js` |
| Repository notifikasi/push | `server/db/notifications-repo.js` |
| Repository kas | `server/db/wallet.js` |
| Argon2id | `server/auth/passwords.js` |
| Cookie sesi | `server/auth/session.js`, `server/auth/middleware.js` |
| Rate limit | `server/auth/rate-limit.js` |
| Route auth | `server/routes/auth.js` |
| Route kas | `server/routes/wallet.js` |
| Route push | `server/routes/push.js` |
| Route notifikasi | `server/routes/notifications.js` |
| Route pengingat/job | `server/routes/reminders.js` |
| Health | `server/routes/health.js` |
| Logika push (SQL) | `server/services/push.js` |
| Logika inbox (SQL) | `server/services/notifications.js` |
| Logika event transaksi (SQL) | `server/services/transaction-notifications.js` |
| Seed akun | `scripts/create-accounts.mjs` |
| Reset password admin | `scripts/reset-password.mjs` |
| Hubungkan Gmail pemulihan | `scripts/link-recovery-emails.mjs` |
| Schema auth | `database/migrations/0002_auth_accounts.sql` |

Server lama berbasis Supabase (`server/push.js`, `server/notifications.js`, `server/transaction-notifications.js`, `api/*.js`) **tetap ada** karena masih dipakai aplikasi produksi Vercel. Logika baru berada di `server/services/` agar tidak saling menimpa. Penghapusan jalur Supabase dilakukan saat cutover (Phase 4/5).

## 2. Kontrak API

```http
POST   /api/auth/login                      {login,password} → profile + cookie
POST   /api/auth/refresh                    rotasi token sesi
POST   /api/auth/logout                     revoke sesi + hapus cookie
GET    /api/auth/me                         profile sesi aktif
POST   /api/auth/change-password            {current,password,confirmation}
POST   /api/auth/recovery/request           {login} → selalu 200 generik
POST   /api/auth/recovery/verify            {token}
POST   /api/auth/recovery/complete          {token,password,confirmation}

GET    /api/wallet                          {state,revision,updated_at,profile}
PUT    /api/wallet                          {state,expected_revision} → 409 saat konflik
GET    /api/members

GET    /api/notifications
POST   /api/push/subscriptions              {endpoint,p256dh,auth}
DELETE /api/push/subscriptions              {endpoint}

POST   /api/reminders/send                  admin
POST   /api/reminders/test                  admin
POST   /api/reminders                       alias admin
GET    /api/internal/jobs/reminders         cron secret
POST   /api/transaction-notifications/process   admin
POST   /api/transaction-notifications       alias admin

GET    /api/health/live
GET    /api/health/ready
```

## 3. Kontrol keamanan yang diterapkan

- **Argon2id** (`@node-rs/argon2`, 19 MiB, t=2, p=1). Tidak ada password default di repo; seed membuat password acak.
- **Sesi**: token opaque 32 byte; hanya **SHA-256 hash** yang disimpan di `app_refresh_sessions`. Cookie `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age`; `Secure` otomatis saat `NODE_ENV=production`.
- **Rotasi sesi** pada `/api/auth/refresh`; logout me-revoke token; ganti/reset password me-revoke semua sesi lain.
- **CSRF/origin**: mutasi dengan header `Origin` hanya diterima dari origin same-host atau allowlist (`APP_ORIGINS` + default produksi/local).
- **Rate limit**: login 10/10 menit per IP+identifier; recovery 5/30 menit; ganti password 10/10 menit. Tanpa lockout permanen.
- **Anti-enumerasi**: login salah selalu 401 generik; recovery selalu 200 generik; recovery token 30 menit sekali pakai.
- **SQL parameterized** di seluruh repository; tidak ada interpolasi input pengguna.
- **Otorisasi server**: identitas dari sesi, bukan body. `PUT /api/wallet` dan endpoint pengingat admin hanya Fakhri.
- **Validasi kas tetap di database** (`save_flex_wallet`): 5 anggota, id unik, nominal, tanggal, alokasi iuran, saldo akhir ≥ 0, CAS revision, event transaksi atomik via trigger.
- **Endpoint push** divalidasi allowlist https sebelum disimpan; langganan 404/410 dihapus.
- **Error handling**: error 5xx tidak membocorkan pesan internal; stack tidak dikirim ke client.
- `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` pada semua respons API.

## 4. Bukti live (PostgreSQL 18.6 lokal)

Smoke test end-to-end terhadap server berjalan (tanpa menampilkan secret):

- health live/ready: OK (`flexkas_app`, PostgreSQL 18.6)
- login viewer & admin: OK, cookie contains `HttpOnly` + `SameSite=Lax`
- `GET /api/auth/me`: profil sesuai sesi
- viewer `PUT /api/wallet`: 403
- admin `PUT /api/wallet`: revision naik; revision lama → 409; state tidak valid → 400
- `GET /api/notifications`: OK
- endpoint push tidak tepercaya: 400
- viewer kirim pengingat: 403; admin kirim pengingat: OK
- cron tanpa secret: 401
- recovery request untuk akun tak ada: 200 generik
- logout: cookie dihapus; sesi lama → 401

## 5. Test

| Perintah | Hasil |
|---|---|
| `npm test` | 46 pass, 0 fail, 1 skip (test PG18 otomatis skip tanpa `DATABASE_URL`) |
| `npm run test:db` | 1 pass (schema, peran admin/viewer, CAS, trigger event, klaim pengingat, push endpoint) |
| `npm run build` | sukses |

Test baru:
- `tests/api-auth.mjs` — cookie, origin/CSRF, 401, recovery generik, rate limit, hash token.
- `tests/postgres.mjs` — integrasi PostgreSQL 18 (dijalankan dalam transaksi yang di-rollback).

## 6. Database

Migration `0002_auth_accounts.sql`: `app_users.recovery_email` (lowercase, unique, pola Gmail) plus index unik parsial. Migration runner tetap idempoten dan checksum-guarded.

Akun lokal sudah dibuat lewat `scripts/create-accounts.mjs`. Password acak disimpan di `.local-data/` (di-ignore Git).

## 7. Keputusan penting: frontend belum dipindah

Aplikasi produksi masih memakai Supabase. Jika frontend di repository langsung diarahkan ke `/api/auth/*`, deploy Vercel berikutnya akan **memutus login produksi** karena endpoint baru hanya berjalan di server Express mandiri (belum di-deploy). Karena aturan melarang cutover, perubahan frontend (`src/cloud.js`, `main.js`, `push-client.js`, recovery, Vite proxy) **tidak di-commit**. Semua kode backend sudah siap; penggantian frontend dilakukan pada Phase 4/5 saat backend sudah berjalan di target deploy.

## 8. Item terbuka

- **Relay email pemulihan** belum dikonfigurasi. Set `RECOVERY_DELIVERY_URL` (menerima `POST {to,subject,text,link}`) atau gunakan `scripts/reset-password.mjs` oleh admin. Untuk dev set `RECOVERY_DEBUG_LINKS=true`.
- **VAPID push** belum diuji end-to-end (butuh perangkat + key produksi).
- **Frontend cutover** (Phase 4/5).
- `scripts/setup-accounts.mjs` versi Supabase masih ada untuk produksi; penghapusan setelah cutover.
- Supabase production tidak diubah.