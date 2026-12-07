# FlexKas — kas tim Flexbox

PWA pencatatan kas untuk tim Flexbox: pemasukan, pengeluaran, iuran mingguan, laporan, dan notifikasi. Satu kas bersama untuk lima akun. Tampilan responsif: HP memakai satu kolom dan navigasi bawah, tablet memakai ruang lebih lebar, desktop mulai 1000px memakai sidebar.

- Produksi: <https://kas-flexbox.vercel.app/>
- Repo: <https://github.com/adityanurarif9-ai/FlexKas>
- Tidak ada file APK. Pemasangan memakai fitur PWA browser.

## Inti aplikasi

- **Frontend** — Vite + vanilla JavaScript di `src/`. Tanpa framework UI.
- **Database** — Supabase Postgres. Data kas disimpan sebagai satu baris JSONB di `flex_wallet`.
- **Auth** — Supabase Auth. Lima akun tetap; Fakhri admin, Adit/Rainer/Kiandra/Bima hanya melihat.
- **Otorisasi** — diperiksa di database lewat RLS dan fungsi `security definer`, bukan hanya tombol UI.
- **API** — fungsi serverless Vercel di `api/` untuk push, kotak notifikasi, tes pengingat, dan cron.
- **Push** — Web Push + VAPID. Perangkat mendaftar sendiri setelah memberi izin.
- **PWA** — manifest, ikon, dan service worker offline shell dibuat saat build.

### Alur data

1. Pengguna login memakai akun tim.
2. `flex_snapshot()` mengembalikan state kas, revision, dan profil.
3. Hanya Fakhri yang lolos `flex_save_wallet()`.
4. Simpan memakai `revision`; versi lama ditolak agar perubahan tidak saling menimpa.
5. Trigger database mencatat transaksi baru sebagai event notifikasi.
6. Frontend memuat ulang kas setiap 60 detik dan notifikasi setiap 15 detik saat tab terlihat.

## Struktur proyek

```text
api/                         Endpoint Vercel: reminders, notifications, push-test, transaction-notifications
server/                      Logika backend: service role, Web Push, klaim pengiriman
src/
  entry.js                   Gate maintenance lalu memuat main.js
  main.js                    Render halaman, state, modal, aksi kas
  cloud.js                   Login Supabase, RPC snapshot/save, request API
  account-policy.js          Aturan akun, admin, iuran, validasi password
  team.js                    Roster awal dan migrasi peran
  cash-import.js             Baca Excel .xlsx di browser dan validasi total
  dues-payment.js            Pembayaran iuran satu bulan / banyak minggu
  annual-report.js           Perhitungan rekap tahunan
  annual-view.js             Tampilan dan CSV rekap tahunan
  notification-*.js          Inbox, kebijakan pesan, penyimpanan status baca
  push-client.js             Aktivasi dan penghentian Web Push
  reminder-alarm.js          Alarm 12 detik saat aplikasi terbuka
  install-*.js               Ajakan pemasangan PWA Android/iPhone
  recovery*.js               Halaman lupa password
  *.css                      Tata letak dan tema
public/                      Manifest, ikon, service worker push
supabase/
  001_team_accounts.sql      Schema utama, RLS, RPC, tabel push
  002_team_display_roles.sql Update label jabatan untuk DB lama (opsional)
  migrations/                Migrasi notifikasi transaksi
scripts/                     Setup akun, push, ikon, service worker, reset password
tests/                       Test node:test + PGlite
index.html                   Halaman aplikasi
reset-password.html          Halaman pemulihan password
vercel.json                  Header cache dan jadwal cron
vite.config.js               Entry app + recovery
```

## Prasyarat

- Node.js **22+**.
- npm.
- Proyek Supabase khusus FlexKas.
- Vercel — hanya diperlukan untuk push notification dan cron produksi.
- HTTPS atau localhost untuk PWA dan Web Push.

## Mulai cepat — UI saja

Cara tercepat melihat tampilan:

```powershell
npm install
npm run dev
```

Buka <http://127.0.0.1:5194/>.

Tanpa `.env.local`, aplikasi tetap tampil tetapi login **nonaktif** dengan pesan:

> Akun tim belum diaktifkan. Pengelola perlu menghubungkan Supabase terlebih dahulu.

Tidak ada mode demo atau login lokal yang melewati Supabase. Untuk login dan menyimpan kas, lanjut ke setup penuh.

## Setup penuh lokal

### 1. Siapkan Supabase

1. Buat proyek baru khusus FlexKas. Jangan campur dengan proyek lain.
2. Di **Authentication**, matikan pendaftaran pengguna baru / *Allow new users to sign up*.
3. Ambil **Project URL** dan **publishable key** dari menu API.
4. Ambil **service_role key** untuk server/pengelola saja. Jangan pernah memakai awalan `VITE_`.

### 2. Jalankan SQL berurutan

Buka SQL Editor Supabase, lalu jalankan:

1. `supabase/001_team_accounts.sql` — schema utama, RLS, RPC, tabel push.
2. `supabase/migrations/20261203125817_transaction_notifications.sql` — event dan pengiriman notifikasi transaksi.
3. `supabase/002_team_display_roles.sql` — **opsional**, hanya untuk database lama yang masih memakai label jabatan sebelumnya.

`001` boleh dijalankan ulang; kas yang sudah ada tidak dihapus. Migrasi notifikasi wajib dijalankan agar notifikasi transaksi berfungsi.

### 3. Isi environment lokal

```powershell
Copy-Item .env.example .env.local
```

Isi minimal:

```dotenv
VITE_SUPABASE_URL=https://PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=PUBLISHABLE_KEY
SUPABASE_URL=https://PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=SERVICE_ROLE_KEY
```

`.env.local` diabaikan Git. Jangan unggah atau kirim isinya ke chat/grup.

### 4. Buat akun tim

```powershell
npm run setup:accounts
```

Skrip membuat lima akun terkonfirmasi tanpa email verifikasi, lalu menghubungkannya ke `flex_profiles`. Password acak disimpan hanya di `.local-data/akun-flexkas-....txt`.

Untuk melanjutkan akun yang belum dibuat:

```powershell
npm run setup:accounts -- rainer kiandra bima
```

Skrip sengaja berhenti pada akun duplikat. Jangan mengambil alih akun yang sudah ada.

### 5. Aktifkan push — opsional

```powershell
npm run setup:push
```

Hasilnya `.local-data/push.env`. Tambahkan isinya ke environment lokal/Vercel:

```dotenv
VITE_VAPID_PUBLIC_KEY=...
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=https://kas-flexbox.vercel.app
CRON_SECRET=...
```

`CRON_SECRET` minimal 32 karakter. Push tidak dapat diuji lewat `npm run dev`; aktivasi push sengaja diblokir di mode development.

### 6. Jalankan aplikasi

```powershell
npm run dev
```

Buka <http://127.0.0.1:5194/>, masuk sebagai Fakhri, lalu impor Excel kas.

### 7. Impor Excel

Buka **Impor Excel** di beranda atau panel tim. Pilih workbook dengan tab **Kas Tim** dan **Catatan Pembayaran**, periksa pratinjau, lalu simpan. File dibaca di browser dan tidak diunggah. Impor mengganti kas bersama, bukan menambah duplikat. Cadangan sebelum impor disimpan lokal.

## Environment variables

| Nama | Sisi | Wajib | Keterangan |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend | Ya | Project URL Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend | Ya | Publishable/anon key, aman tampil |
| `VITE_VAPID_PUBLIC_KEY` | Frontend | Push | Kunci publik VAPID |
| `SUPABASE_URL` | Backend | Ya | Project URL untuk server |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend | Ya | Service role, rahasia server |
| `VAPID_PUBLIC_KEY` | Backend | Push | Sama dengan `VITE_VAPID_PUBLIC_KEY` |
| `VAPID_PRIVATE_KEY` | Backend | Push | Rahasia, server saja |
| `VAPID_SUBJECT` | Backend | Push | URL aplikasi |
| `CRON_SECRET` | Backend | Cron | Minimal 32 karakter |

Aturan aman:

- Jangan memberi awalan `VITE_` pada service key, VAPID private, atau `CRON_SECRET`.
- `scripts/check-env.mjs` menolak penempatan rahasia pada nama frontend saat `npm run build`.
- `npm run dev` tidak menjalankan pemeriksaan itu; tetap disiplin saat mengisi `.env.local`.

## Perintah npm

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server lokal `http://127.0.0.1:5194/` |
| `npm run build` | Cek env, buat ikon, build Vite, buat `dist/sw.js` |
| `npm run preview` | Pratinjau hasil build di port yang sama |
| `npm test` | Jalankan seluruh test |
| `npm run icons` | Buat ulang ikon PNG 180/192/512px |
| `npm run setup:accounts` | Buat lima akun tim dan profilnya |
| `npm run setup:push` | Buat pasangan VAPID dan `CRON_SECRET` |

Pemulihan password oleh owner:

```powershell
node --env-file=.env.local scripts/reset-password.mjs adit
```

## Build dan deploy Vercel

```powershell
npm run build
npm run preview
```

Hasil build ada di `dist/`.

Impor repo ke Vercel:

- Framework: **Vite**
- Build command: `npm run build`
- Output directory: `dist`
- Tambahkan seluruh environment Production, lalu redeploy.

`vercel.json` sudah mengatur:

- Cache `no-store` untuk `sw.js` dan `sw-push.js`.
- Cache `no-cache` untuk halaman, manifest, dan aset logo.
- Cron harian `/api/reminders` pukul **11:00 UTC / 18:00 WIB**.

Pada paket Vercel Hobby, waktu eksekusi cron bisa bergeser dalam satu jam. PWA dan push memerlukan HTTPS; `localhost` dianggap aman untuk pengembangan.

## Aturan data dan akses

- Lima anggota tetap: Adit, Rainer, Kiandra, Bima, Fakhri.
- Fakhri satu-satunya admin/bendahara. Empat lainnya viewer.
- Hak akses diperiksa di database. Permintaan ubah dari viewer ditolak meskipun memanggil RPC langsung.
- Data kas berupa satu state JSONB: anggota, transaksi, periode iuran, nominal mingguan, saldo awal.
- Simpan memakai `revision`; perangkat dengan versi lama mendapat error dan harus memuat ulang.
- Transaksi maksimal 20.000, anggota tepat 5, saldo tidak boleh negatif.
- Status iuran memakai **tahun + nomor minggu**, bukan tanggal pembayaran. Lebih bayar tidak otomatis dipindahkan ke minggu lain.
- Impor Excel mengganti seluruh kas bersama. Ekspor/cadangkan data lama sebelum impor.
- Kas tidak dapat dimuat atau diubah tanpa internet dan sesi akun yang sah.

## Fitur

### Kas dan laporan

- Beranda, transaksi, iuran, laporan, anggota.
- Tambah/edit/hapus transaksi dengan pemeriksaan saldo.
- Filter bulan, pencarian, laporan arus kas, rincian kategori.
- Ekspor CSV dan cetak.
- Laporan tahunan: saldo awal/akhir, 12 bulan, rekap iuran per anggota.
- Pembayaran iuran satu bulan atau beberapa minggu sekaligus; satu pembayaran dipecah per minggu.

### Notifikasi dan pengingat

- Inbox untuk semua akun; badge belum dibaca disimpan per akun/perangkat.
- Push Web Push untuk pengingat iuran dan transaksi baru.
- Fakhri dapat mengirim pengingat atau tes per anggota.
- Pengingat biasa dibatasi satu kali per akun + minggu + hari Jakarta.
- Alarm dua nada maksimal 12 detik hanya saat aplikasi terbuka.
- Notifikasi transaksi dibuat dalam transaksi database yang sama dengan penyimpanan kas.
- Detail nama dan nominal tidak ditampilkan di layar kunci.

### PWA dan pemulihan

- Ajakan pemasangan pada kunjungan pertama Android/iPhone.
- Shell offline disimpan; data kas tetap memerlukan jaringan.
- Ganti password dari menu Akun.
- Lupa password lewat Gmail yang sudah dihubungkan owner; detail di [PANDUAN-AKUN-NOTIFIKASI.md](./PANDUAN-AKUN-NOTIFIKASI.md).

## Troubleshooting

| Gejala | Penyebab | Solusi |
| --- | --- | --- |
| `Port 5194 is already in use` | Server Vite lama masih hidup | Hentikan proses node lama, lalu `npm run dev` lagi |
| Tombol masuk `disabled` | `.env.local` kosong / key belum diisi | Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` |
| `Akun tim belum diaktifkan` | Env frontend tidak terbaca | Restart `npm run dev` setelah mengubah `.env.local` |
| `Akun belum diizinkan untuk FlexKas` | `flex_profiles` belum terhubung | Jalankan `npm run setup:accounts` dan periksa pemetaan |
| `/api/*` 404 di local | Vite tidak menjalankan fungsi Vercel | Pakai `vercel dev` atau uji di deployment |
| Push gagal saat development | Aktivasi push diblokir di mode dev | Uji lewat HTTPS/Vercel, lalu pasang di layar utama |
| Notifikasi transaksi tidak muncul | Migrasi belum dijalankan | Jalankan `supabase/migrations/20261203125817_transaction_notifications.sql` |
| `Kas sudah berubah` saat menyimpan | Revision sudah bergeser | Muat ulang kas, lalu ulangi perubahan |
| iPhone tidak menerima push | iOS < 16.4 atau belum dipasang | Update iOS dan tambahkan ke Layar Utama |

## Testing dan keamanan

```powershell
npm test
```

Test memakai `node:test` dan PGlite, mencakup:

- Login alias dan penolakan pendaftaran publik.
- RLS, admin tetap, revision conflict, isolasi subscription.
- Iuran mingguan, cicilan, pergantian tahun, lebih bayar.
- Impor Excel dan penolakan data tidak cocok.
- Notifikasi, klaim pengiriman, alarm, dan inbox.
- Laporan tahunan dan pemulihan password.

Prinsip keamanan:

- Tidak ada password bawaan atau data keuangan asli di repository.
- Service key, VAPID private, dan `CRON_SECRET` hanya untuk server.
- `.env*` (kecuali `.env.example`), `.local-data/`, `*.xlsx`, dan `dist/` diabaikan Git.
- API memakai Bearer token akun; cron memakai `CRON_SECRET` dengan perbandingan waktu konstan.
- Endpoint push dibatasi ke layanan push tepercaya; langganan mati dihapus saat 404/410.

## Dokumentasi lanjutan

- Setup akun, notifikasi, push, dan pemulihan lengkap: [PANDUAN-AKUN-NOTIFIKASI.md](./PANDUAN-AKUN-NOTIFIKASI.md).
- Konfigurasi deploy: `vercel.json`.
- Schema database: `supabase/001_team_accounts.sql` dan `supabase/migrations/`.

## Migrasi ke PostgreSQL mandiri

Status migrasi: lihat tabel status di [`.Migrasi-Postgre-Deploy-VPS/README.md`](./.Migrasi-Postgre-Deploy-VPS/README.md) dan log di `.Migrasi-Postgre-Deploy-VPS/reports/EXECUTION-LOG.md`.

| Fase | Status |
|---|---|
| Phase 0 — Audit repository & infrastruktur | `PASS` |
| Phase 1 — Fondasi PostgreSQL 18 lokal | `PASS` |
| Phase 2 — Backend API, auth, decoupling Supabase | `NOT STARTED` |
| Phase 3 — Migrasi data & parity fitur | `NOT STARTED` |
| Phase 4 — PostgreSQL VPS & Coolify | `NOT STARTED` |
| Phase 5 — Deploy, cutover, rollback | `NOT STARTED` |

Fondasi PostgreSQL mandiri (Phase 1):

- Schema baru: `database/migrations/0001_initial_schema.sql` (tanpa `auth.*`, tanpa RLS Supabase; otorisasi diputuskan backend).
- Pool koneksi: `server/db/pool.js`; transaksi: `server/db/transaction.js`; migration runner: `server/db/migrate.js`; repository kas: `server/db/wallet.js`.
- Jalankan migration: `node --env-file=.env.local scripts/migrate-db.mjs`.
- `DATABASE_URL` hanya di `.env.local` (diabaikan Git) dan hanya untuk server. Jangan pernah memakai awalan `VITE_`.

Aplikasi produksi masih memakai Supabase sampai Phase 2 selesai. Database Supabase production tidak diubah oleh pekerjaan migrasi ini.