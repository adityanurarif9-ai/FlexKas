# FlexKas

FlexKas adalah PWA pencatatan kas bersama tim Flexbox. Aplikasi menggunakan Vite dan JavaScript di browser, API Node.js/Express, serta PostgreSQL 18. Autentikasi, data kas, inbox, dan status push dilayani backend mandiri.

## Arsitektur

```text
Browser / PWA
  └─ HTTPS, satu origin
      ├─ aset frontend: Vite build → Nginx
      └─ /api/* → Express → PostgreSQL 18
```

- **Frontend:** Vite + JavaScript. Fitur laporan, iuran, transaksi, dan impor workbook berjalan di browser; perubahan kas disimpan lewat API.
- **Backend:** Express, cookie sesi `HttpOnly`, password Argon2id, pembatasan percobaan login, validasi admin/viewer, notifikasi, pengingat, dan Web Push.
- **Database:** PostgreSQL 18. Data kas disimpan sebagai snapshot JSONB dengan revision check; event transaksi dan status pengiriman notifikasi disimpan pada tabel PostgreSQL.
- **Akses:** Fakhri adalah satu-satunya admin. Adit, Rainer, Kiandra, dan Bima hanya dapat melihat. Pendaftaran publik tidak tersedia.
- **Domain production final:** `https://flexkas.flexbox.web.id`. Jangan gunakan domain ini untuk staging atau mengubah DNS sebagai bagian Phase 4.

Frontend runtime tidak menggunakan Supabase. Skema Supabase dan berkas historis terkait tidak menjadi jalur runtime atau sumber data deployment. Aplikasi PostgreSQL baru tidak mengimpor data kas dari Supabase; database development lokal tetap tersendiri.

## Prasyarat

- Node.js 22 atau lebih baru dan npm.
- PostgreSQL 18 untuk development dan integration test.
- HTTPS untuk PWA dan Web Push di staging/production.

## Menjalankan lokal

1. Pasang dependensi dan buat konfigurasi lokal:

   ```powershell
   npm ci
   Copy-Item .env.example .env.local
   ```

2. Atur `DATABASE_URL` pada `.env.local` ke database PostgreSQL lokal. Untuk database development yang sudah ada, pertahankan database dan kredensialnya. Migration runner mencatat checksum dan tidak mengosongkan wallet.

3. Terapkan migration yang belum ada:

   ```powershell
   npm run migrate:db
   ```

4. Pada database baru saja, buat akun yang memang belum ada. Script menghasilkan password acak pada `.local-data/` dan tidak menampilkannya di log. Akun yang sudah punya password **tidak** ditimpa; gunakan `--rotate <anggota>` untuk mengganti satu akun secara sengaja.

   ```powershell
   npm run setup:accounts -- fakhri adit rainer kiandra bima
   ```

5. Jalankan API dan frontend pada dua terminal:

   ```powershell
   npm run dev:api
   ```

   ```powershell
   npm run dev
   ```

   Buka <http://127.0.0.1:5194/>. Vite meneruskan `/api/*` ke API lokal pada port `8787`.

## Environment

| Variabel | Kegunaan |
|---|---|
| `DATABASE_URL` | Koneksi PostgreSQL backend; jangan pernah diberi awalan `VITE_` |
| `NODE_ENV`, `HOST`, `PORT` | Mode dan alamat bind API; production memakai cookie `Secure` |
| `APP_ORIGIN`, `APP_ORIGINS` | Origin aplikasi untuk tautan pemulihan dan validasi origin mutasi |
| `TRUST_PROXY` | Jumlah reverse-proxy tepercaya (production: `2` = Coolify proxy + nginx) |
| `VITE_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push; hanya kunci publik yang boleh masuk ke bundle frontend |
| `CRON_SECRET` | Bearer secret minimal 32 karakter untuk job pengingat terjadwal |
| `RECOVERY_DELIVERY_URL` | Endpoint pengiriman email pemulihan; kosong berarti email tidak dikirim |
| `DATABASE_POOL_MAX`, `DATABASE_*` | Batas koneksi dan timeout pool PostgreSQL |

`.env.local`, `.local-data/`, password, cookie, VAPID private key, dan cron secret tidak boleh di-commit. `npm run setup:push` membuat kunci lokal pada `.local-data/push.env`; jangan tampilkan atau bagikan file itu.

## Endpoint API utama

Semua endpoint menggunakan origin aplikasi yang sama. Endpoint privat memerlukan cookie sesi; izin admin diperiksa backend.

| Method | Path | Fungsi |
|---|---|---|
| `POST` | `/api/auth/login` | Login dan membuat cookie sesi |
| `POST` | `/api/auth/refresh` | Rotasi sesi; dipanggil saat aplikasi dibuka |
| `POST` | `/api/auth/logout` | Revoke sesi dan menghapus cookie |
| `GET` | `/api/auth/me` | Membaca profil sesi |
| `POST` | `/api/auth/change-password` | Mengganti password |
| `POST` | `/api/auth/recovery/request` | Meminta tautan pemulihan dengan respons generik |
| `POST` | `/api/auth/recovery/verify` | Memvalidasi token pemulihan sekali pakai |
| `POST` | `/api/auth/recovery/complete` | Menyelesaikan pemulihan password |
| `GET`, `PUT` | `/api/wallet` | Membaca snapshot atau menyimpan dengan revision check |
| `GET` | `/api/notifications` | Membaca inbox akun aktif |
| `POST`, `DELETE` | `/api/push/subscriptions` | Mengikat/melepas perangkat dari akun sesi |
| `POST` | `/api/reminders/send` | Mengirim pengingat oleh admin |
| `POST` | `/api/reminders/test` | Mengirim tes oleh admin |
| `POST` | `/api/transaction-notifications/process` | Memproses push event transaksi oleh admin |
| `GET` | `/api/internal/jobs/reminders` | Job terjadwal dengan `Authorization: Bearer <CRON_SECRET>` |
| `GET` | `/api/health/live`, `/api/health/ready` | Kesehatan API dan koneksi database |

## Pengujian

```powershell
npm test
npm run test:db
npm run build
```

`npm run test:db` memakai PostgreSQL yang dituju `DATABASE_URL`, memeriksa versi 18, lalu menjalankan assertion di transaksi yang di-rollback. Migration runner dapat menerapkan migration baru jika ada; periksa migration sebelum menjalankannya pada database yang berisi data.

Browser testing pada HTTPS, pengiriman email recovery, dan push nyata ke perangkat merupakan validasi staging. Browser lokal tidak dapat membuktikan perilaku layanan email, sertifikat domain, atau push browser produksi.

## Status Phase 3

Phase 3 implementasi berstatus **PASS** berdasarkan laporan dan pengujian aktual; pengiriman email recovery, browser staging berautentikasi, HTTPS, dan push perangkat masih validasi staging. Phase 4 audit VPS dan konfigurasi Compose sudah disiapkan. Resource Coolify belum dibuat sambil menunggu konfirmasi bahwa beban staging berbagi VPS dengan Coolify/aplikasi existing. Database development lokal `FlexKas` tidak boleh di-reset.

Folder [`.Migrasi-Postgre-Deploy-VPS/`](./.Migrasi-Postgre-Deploy-VPS/README.md) adalah arsip legacy. Jangan mengikuti langkah ekspor/impor Supabase atau menjalankan prosedur migrasi data di dalamnya.

## VPS deployment via Coolify

Root `docker-compose.yml` is the Git-based deployment source in Coolify (branch
`main`, build context `.`). The stack:

- builds the Vite frontend into an nginx static image and proxies `/api/*` to
  the private Express API;
- runs migrations in a one-shot `migrate` job using `flexkas_migrator`;
- runs the API with the least-privilege `flexkas_api` role;
- runs PostgreSQL 18 on an internal network with a named volume and no published
  port.

Production target is `https://flexkas.flexbox.web.id`. In Coolify create the
production environment, add this repository as a Docker Compose application,
set `APP_ORIGIN=https://flexkas.flexbox.web.id` and `TRUST_PROXY=2`, then attach
the domain to the **web** service (internal port `80`). Put every database
password and VAPID/cron secret in Coolify's secret store — never in Git. Generate
URL-safe secrets with `openssl rand -hex 32` because they are interpolated into
`DATABASE_URL`.

Do not enable the scheduler or real push delivery until accounts and recipients
are approved. Bootstrap accounts once after the first healthy deploy; see
[`VPS-DEPLOYMENT-READINESS.md`](./VPS-DEPLOYMENT-READINESS.md) for the full
audit, fixes, validation, backup/restore procedure, and remaining owner actions.
