# 02 — Prompt untuk Local Coding Agent: Phase 3

Salin seluruh isi dokumen ini ke OpenCode CLI atau Codex App yang membuka repository FlexKas pada komputer development.

---

# MASTER PROMPT — PHASE 3: POSTGRESQL INTEGRATION & FEATURE PARITY

Repository: `https://github.com/adityanurarif9-ai/FlexKas`  
Target branch: `main`  
Local database: PostgreSQL 18.6  
Database name lokal yang sudah ada: `FlexKas`  
Domain target: `flexkas.flexbox.web.id`  
Timezone: `Asia/Jakarta`

## Misi

Selesaikan Phase 3 dengan menghubungkan seluruh frontend FlexKas ke backend standalone dan PostgreSQL 18. Buat aplikasi mandiri yang tidak lagi membutuhkan Supabase untuk login, wallet, recovery, push, maupun notification runtime.

**Tidak ada migrasi data Supabase.** Jangan mengekspor, mengimpor, menyalin, atau merekonsiliasi transaksi/wallet lama. Gunakan business logic, schema, dan UI lama hanya sebagai referensi perilaku yang harus dipertahankan.

## A. Baca aturan dan audit kondisi aktual

Wajib baca:

```text
.FlexKas-SelfHosted-Roadmap/00-GLOBAL-AGENT-RULES.md
.FlexKas-SelfHosted-Roadmap/01-REVISED-MASTER-ROADMAP.md
.FlexKas-SelfHosted-Roadmap/06-ENVIRONMENT-SECRETS-MATRIX.md
.FlexKas-SelfHosted-Roadmap/07-ACCEPTANCE-ROLLBACK-AND-HANDOVER.md
```

Jika nama folder berbeda pada repository, temukan dokumen ini dari root.

Periksa:

```bash
git status --short --branch
git log -8 --oneline
npm test
npm run test:db
npm run build
```

Catat baseline. Jangan reset database lokal atau menimpa perubahan pengguna.

## B. Pertahankan backend Phase 2

Audit dan gunakan implementasi yang sudah ada:

```text
server/app.js
server/index.js
server/auth/
server/db/
server/routes/
server/services/
database/migrations/
```

Jangan membuat ulang seluruh backend bila modul yang ada sudah benar. Refactor minimal dan pertahankan kontrak yang masih dipakai.

Periksa secara khusus:
- Auth login dan session cookie.
- Cookie HttpOnly, Secure pada production, SameSite.
- Refresh session rotation/revocation.
- CSRF/Origin checks pada seluruh mutating routes.
- Argon2id.
- Rate limiting.
- Role authorization dari database.
- API wallet dan expected revision.
- Recovery token single-use + expiry.
- Push subscriptions dan notifications.
- Database pool, transaction wrapper, dan graceful shutdown.

## C. Frontend decoupling dari Supabase

Audit pemanggilan Supabase secara menyeluruh, minimal:

```text
src/cloud.js
src/main.js
src/entry.js
src/recovery.js
src/recovery-page.js
src/push-client.js
src/notification-store.js
src/notification-view.js
public/sw-push.js
scripts/
api/
```

Cari:

```text
@supabase/supabase-js
createClient
cloud.auth
cloud.rpc
VITE_SUPABASE_
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
```

Migrasikan frontend ke API standalone:

- Login -> `POST /api/auth/login`.
- Session restore -> `GET /api/auth/me` atau endpoint session yang benar-benar tersedia.
- Logout -> `POST /api/auth/logout`.
- Change password -> endpoint backend yang sudah ada.
- Wallet read -> `GET /api/wallet`.
- Wallet save -> `PUT /api/wallet` dengan expected revision.
- Push subscribe/unsubscribe -> cookie-authenticated API.
- Inbox -> API notification.
- Recovery request/verify/complete -> API token mandiri.

Jangan mengarang endpoint. Cocokkan dengan router aktual dan buat API contract yang konsisten.

Semua fetch auth/API harus menggunakan `credentials: "include"` bila memakai cookie session. Gunakan `cache: "no-store"` untuk respons autentikasi dan data kas. Jangan menyimpan session/access token di localStorage atau IndexedDB.

## D. Same-origin API architecture

Target production:

```text
https://flexkas.flexbox.web.id/
https://flexkas.flexbox.web.id/api/*
```

Untuk development, gunakan Vite proxy `/api` ke backend lokal atau konfigurasi API base URL yang jelas.

Jangan memasukkan secret ke `VITE_*`. Frontend hanya boleh memiliki nilai publik seperti VAPID public key dan URL API jika benar-benar diperlukan.

Tambahkan/pertahankan CSP dan service-worker rules agar API/auth response tidak masuk cache.

## E. Database fresh-start, bukan data migration

Gunakan PostgreSQL schema/migration mandiri yang sudah dibuat.

Persyaratan:
- Migration versioned dan repeatable.
- Seed lima anggota dengan role tetap.
- Fakhri satu-satunya admin.
- Empat anggota lain viewer.
- Tidak ada transaksi lama Supabase.
- Jangan menebak opening balance.
- State awal dan dues periods harus mengikuti aturan bisnis yang disepakati.
- Jangan menghapus data pada database `FlexKas` yang sudah ada.
- Untuk destructive integration test, buat database test terpisah dan verifikasi nama database sebelum test.

Jangan menjalankan `setup:accounts` atau script lain yang mengganti password tanpa membaca implementasi dan memastikan tidak menimpa kredensial lokal yang sudah ada.

Buat bootstrap pertama yang aman:
- Tidak ada public signup.
- Akun dibuat oleh owner/admin.
- Password setup menggunakan token sekali pakai dengan expiry atau flow aktivasi setara.
- Password disimpan Argon2id.
- Credential tidak tampil pada CI logs atau source.
- Sediakan panduan owner untuk mengaktifkan lima akun.

## F. Feature parity yang wajib diuji

### Kas dan transaksi
- Snapshot wallet.
- Income/expense create, edit, delete.
- Validation amount/date/category/member.
- Saldo tidak boleh negatif.
- Expected revision/CAS.
- Concurrent save dan stale revision response.
- Event notifikasi transaksi hanya dibuat satu kali dan atomik dengan wallet save.

### Iuran
- Weekly dues.
- Cicilan.
- Pembayaran sekaligus.
- Pembayaran beberapa minggu.
- Bayar di muka.
- Lebih bayar sesuai aturan lama.
- Tahun/minggu baru.
- Rekap per anggota.
- Periode berdasarkan tahun + nomor minggu; jangan mengubah aturan hanya berdasarkan tanggal pembayaran.

### Laporan
- Bulanan.
- Tahunan.
- Opening/closing balance.
- Income/expense totals.
- Category breakdown.
- CSV export.
- Print layout.

### Excel import
- Kas Tim.
- Catatan Pembayaran.
- Preview.
- Validasi format/record.
- Duplicate rejection.
- Backup sebelum replace.
- Restore backup.
- Atomic save dan revision handling.

### Auth & access
- Login lima anggota.
- Session restore/refresh.
- Logout.
- Change password.
- Password recovery.
- Viewer read-only.
- Fakhri admin.
- API menolak viewer mutation meski request dibuat manual.

### Notifications / push
- In-app inbox.
- Read/unread.
- Subscribe/unsubscribe per user/device.
- Reminder claim idempotency.
- Transaction notification idempotency.
- Push test hanya ke perangkat test yang disetujui.
- Expired subscription cleanup 404/410.
- Timezone Asia/Jakarta.
- Jangan mengirim notifikasi nyata saat test otomatis; gunakan mock sender.

### PWA
- Manifest.
- Install flow.
- Service worker update.
- Offline shell.
- API/auth tidak di-cache.
- HTTPS behavior diuji di staging pada phase berikutnya.

## G. Recovery delivery

Implementasikan dan uji recovery service, tetapi jangan mengklaim email production aktif bila `RECOVERY_DELIVERY_URL` belum dikonfigurasi.

Jika delivery provider belum tersedia:
- Test token flow dengan mock delivery.
- Token sekali pakai, hashed at rest, expiry.
- Response publik tidak mengungkap account existence.
- Tandai email delivery `NEEDS OWNER ACTION`.

## H. Remove Supabase runtime safely

Setelah semua fitur memakai API standalone:

- Hapus import `@supabase/supabase-js` dari runtime frontend/backend.
- Hapus env Supabase runtime yang tidak dipakai.
- Hapus scripts legacy hanya setelah memastikan tidak dipakai untuk kebutuhan archive.
- Jangan hapus folder `supabase/` bila masih diperlukan sebagai historical schema/reference; tandai sebagai legacy/reference-only.
- `npm ls @supabase/supabase-js` dan `rg` untuk memverifikasi runtime dependency.
- Pastikan Vercel legacy masih tidak terganggu sampai Phase 5 cutover; jangan menghapus deployment lama.

## I. QA dan bukti

Jalankan:

```bash
npm test
npm run test:db
npm run build
npm audit
```

Tambahkan live PostgreSQL 18 integration tests. PGlite bukan pengganti test server PostgreSQL sesungguhnya.

Tambahkan browser/E2E tests bila test harness tersedia. Jika tidak, buat manual QA checklist dengan bukti yang jelas.

Pastikan:
- API routes semua teruji.
- Frontend menggunakan cookie API.
- Tidak ada Supabase runtime imports.
- Tidak ada secret di bundle `dist/`.
- Tidak ada API response sensitif di service-worker cache.
- Tidak ada regression terhadap business rules.

## J. Dokumentasi dan commit

Buat/perbarui:

```text
.FlexKas-SelfHosted-Roadmap/reports/PHASE-3-IMPLEMENTATION-REPORT.md
.FlexKas-SelfHosted-Roadmap/reports/PHASE-3-FEATURE-PARITY.md
.FlexKas-SelfHosted-Roadmap/reports/PHASE-3-SECURITY-REVIEW.md
.FlexKas-SelfHosted-Roadmap/reports/PHASE-3-OWNER-ACTIONS.md
```

Catat file, test, commit, known issues, dan owner action.

Commit milestone secara terpisah dan push normal ke `origin main` hanya jika test/build lulus. Jangan push secret atau file `.local-data`.

## K. Phase 3 exit gate

Phase 3 `PASS` hanya bila:
- Frontend berjalan memakai API mandiri.
- Tidak ada Supabase runtime dependency.
- PostgreSQL 18 local integration tests lulus.
- Lima akun/role seed benar.
- Financial features diuji dengan database baru.
- Auth/session/recovery flows diuji.
- Notifications/push flows diuji dengan mock dan device test bila tersedia.
- PWA/service-worker tidak merusak auth/API.
- Build lulus.
- Security review selesai.
- Owner tahu data lama Supabase tidak dipindahkan.

Jika recovery email, device push, atau real browser environment belum tersedia, tandai sub-item tersebut `NEEDS OWNER ACTION`; jangan menyembunyikan keterbatasan. Jangan mengklaim Phase 3 PASS bila blocker menghalangi fitur wajib.

**JANGAN mengerjakan Phase 4/5 dari prompt ini.**
