# 04 — Phase 2: Backend API, Authentication, dan Supabase Decoupling

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


## Tujuan

Membangun backend Node.js permanen sebagai satu-satunya pintu akses database. Lepaskan frontend/API dari Supabase SDK setelah seluruh pengganti siap dan test lulus.

## Arsitektur service

- `flexkas-web`: Vite static build.
- `flexkas-api`: Node.js HTTP server untuk business API, authentication, dan Web Push.
- PostgreSQL: hanya dapat diakses backend melalui private network/localhost.

Gunakan satu origin dengan reverse proxy `/api/*` ke backend bila memungkinkan. Jangan menganggap Vite dev server atau static hosting otomatis menyediakan API Vercel.

## Modul backend yang disarankan

Nama folder boleh mengikuti konvensi repository, tetapi tanggung jawab harus terpisah:

```text
server/
  app.js                 # build HTTP application
  index.js               # start/listen/graceful shutdown
  config/env.js          # validate environment
  db/pool.js             # pg Pool
  db/migrations/         # versioned SQL
  middleware/
    authenticate.js
    authorize.js
    rate-limit.js
    csrf.js
    error-handler.js
  routes/
    auth.routes.js
    wallet.routes.js
    members.routes.js
    notifications.routes.js
    push.routes.js
    reminders.routes.js
    health.routes.js
  services/
    auth.service.js
    wallet.service.js
    notification.service.js
    reminder.service.js
    push.service.js
```

Jangan sekadar menyalin handler Vercel ke server permanen tanpa memperbaiki lifecycle, request/response handling, shutdown, concurrency, dan konfigurasi.

## Authentication specification

### User/account model

- Tidak ada public signup.
- Pertahankan lima member mapping.
- Fakhri satu-satunya admin.
- Pertahankan kemudahan login alias/email setelah memeriksa `src/account-policy.js`.
- `app_users` menyimpan ID, normalized login identifier, Argon2id hash, member key, status, dan timestamps.
- Unique constraint melindungi login identifier dan member mapping.
- Disabled/locked user tidak dapat memperoleh session.

### Password handling

- Hash dengan Argon2id menggunakan library terpelihara dan parameter yang sesuai resource VPS.
- Jangan menyimpan plaintext atau reversible password.
- Rate limit login berdasarkan identifier/IP; hindari permanent lockout yang membuka DoS.
- Jangan log password, hash, reset token, OTP, atau cookie.
- Password reset harus melalui owner/admin initiated flow atau recovery yang benar-benar terverifikasi. Audit prosedur recovery Gmail yang sudah ada sebelum mendesain ulang.

### Session model

- Access token pendek umur (misalnya 5–15 menit; nilai final ditetapkan lewat threat model).
- Refresh token opaque random, disimpan hash di database, expiry jelas, rotate saat refresh, revoke saat logout/perubahan password.
- Cookie `HttpOnly`, `Secure` pada HTTPS, `SameSite=Lax` bila same-origin.
- Cookie-authenticated mutation dilindungi Origin/Host validation dan CSRF token/header sesuai framework.
- Validasi user status dan session status di server.
- Jangan menyimpan refresh token jangka panjang di `localStorage`.
- Signing secret dihasilkan acak, hanya pada backend, dan punya prosedur rotasi.

## Authorization specification

- Authentication middleware membuat trusted principal dari session yang sudah diverifikasi.
- Authorization middleware memeriksa member mapping dari database.
- Jangan menerima `member_key`, `user_id`, `role`, atau `isAdmin` dari request body sebagai bukti hak akses.
- Fakhri (`member_key='fakhri'`) admin; empat anggota lain viewer.
- Wallet save/edit/delete, import kas, dues setting/payment, reminder send, dan test push hanya admin sesuai perilaku aktual.
- Viewer hanya dapat membaca data tim yang memang dibagikan dan mengelola subscription perangkat miliknya sendiri.
- User tidak dapat menambah/menghapus subscription user lain.

## API contract minimum

Dokumentasikan JSON contract, status code, auth requirement, validation, pagination, dan idempotency untuk:

| Method | Path | Fungsi |
|---|---|---|
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/refresh` | Rotasi refresh session |
| POST | `/api/auth/logout` | Revoke session |
| GET | `/api/auth/me` | Profil/session aktif |
| POST | `/api/auth/change-password` | Ganti password |
| POST | `/api/auth/admin/reset-password` atau owner script | Reset oleh owner, alur final harus disetujui |
| GET | `/api/wallet/snapshot` | State/revision/profile |
| PUT | `/api/wallet` | Save snapshot dengan expected revision |
| GET | `/api/members` | Roster anggota |
| GET | `/api/notifications` | Inbox akun aktif |
| POST | `/api/push/subscriptions` | Daftarkan perangkat aktif |
| DELETE | `/api/push/subscriptions/:id` | Hapus subscription milik sendiri |
| POST | `/api/admin/reminders` | Admin send reminder |
| POST | `/api/admin/push-test` | Admin test push |
| POST | `/api/internal/jobs/reminders` | Job scheduler terproteksi |
| GET | `/api/health/live` | Liveness |
| GET | `/api/health/ready` | Readiness tanpa membocorkan credential |

URL boleh disesuaikan, tetapi dokumentasikan dan update caller secara konsisten.

## Wallet save behavior

- Gunakan DB transaction.
- Lock wallet row dengan `SELECT ... FOR UPDATE`.
- Bandingkan `expected_revision` dengan revision aktual.
- Jika tidak sama, kembalikan HTTP `409`; client harus reload sebelum retry.
- Validasi payload di server dan pertahankan constraint DB yang relevan.
- Naikkan revision tepat sekali per successful save.
- Buat `flex_transaction_events` dalam transaksi yang sama.
- Pastikan retry/idempotency tidak menggandakan save atau event.
- Gunakan parameterized SQL.

## Notifikasi dan Web Push

- Port business logic dari `server/push.js`, `server/notifications.js`, dan `server/transaction-notifications.js`.
- Ganti Supabase REST/RPC dengan repository/query PostgreSQL.
- Pertahankan daily reminder claim berbasis `Asia/Jakarta`.
- Pertahankan unique claim, stale-processing recovery, dan cooldown test push.
- Hapus subscription invalid/expired saat provider mengembalikan 404/410.
- Validasi push endpoint allowlist dan cegah SSRF.
- Cron endpoint memakai secret panjang dan constant-time compare; scheduler Coolify dapat memanggil service internal.
- Inbox harus tetap tersedia tanpa push config atau device subscription.

## Frontend migration

- Ganti `src/cloud.js` dengan API client yang mempertahankan fungsi/contract yang dibutuhkan UI.
- Perbarui `src/main.js`, `src/auth-ui.js`, recovery, push client, dan service worker sesuai API baru.
- Frontend tidak boleh mengetahui `DATABASE_URL`, DB password, JWT signing secret, VAPID private key, atau admin service token.
- Pertahankan pesan error yang mudah dipahami pengguna.
- Uji refresh halaman/PWA session restore.

## Gate penghapusan Supabase

Jangan hapus package `@supabase/supabase-js`, SQL lama, atau setup scripts sebelum:

1. Tidak ada runtime import/panggilan SDK tersisa di production code.
2. Auth, snapshot/save, password, inbox, subscription, reminder, transaction notices memakai API baru.
3. Semua test lulus.
4. Production build tidak meminta `VITE_SUPABASE_*`.
5. Runbook data migration dan rollback siap.

Sesudah gate lulus, arsipkan SQL lama (misalnya direktori legacy) atau pertahankan sebagai riwayat yang jelas. Jangan hapus sejarah schema tanpa persetujuan owner.

## Acceptance criteria

- [ ] Backend service berjalan secara lokal.
- [ ] Login valid/invalid, refresh, logout, revocation berjalan.
- [ ] Argon2id digunakan; tidak ada plaintext password.
- [ ] Hanya Fakhri admin; viewer mutation ditolak `403`.
- [ ] Cookie, CSRF, Origin, rate limits diuji.
- [ ] API contract terdokumentasi dan tervalidasi.
- [ ] Frontend tidak lagi memakai Supabase untuk fitur yang sudah dipindah.
- [ ] Push, inbox, reminder, transaction notice berjalan dengan PostgreSQL lokal.
- [ ] Health/readiness dan graceful shutdown berfungsi.
- [ ] `npm test`, build, dan PostgreSQL 18 tests lulus.
