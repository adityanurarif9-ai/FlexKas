# FlexKas — Production Deployment Report

Tanggal cutover: 2026-12-11
Operator: OpenCode (Senior DevOps / PostgreSQL / Backend / Deployment)
Domain: https://flexkas.flexbox.web.id
VPS: 217.216.146.40 (Ubuntu 24.04, 2 vCPU / 4 GB, Coolify 4.7.10)

Dokumen ini hanya memuat fakta yang diverifikasi lewat SSH ke VPS dan pengujian
HTTP eksternal. Tidak ada password, token, cookie, atau isi `.env` di sini.

---

## 1. Commit dan deployment

| Item | Nilai |
|---|---|
| Branch | `main` |
| Commit lokal / `origin/main` | `f6c92adefae63f0acab957770a7c41d68a6489ce` |
| Commit sebelumnya yang berjalan | `3c24f42c276029b9e2a25d7793263a8cb699dcbe` |
| Working tree saat mulai | bersih (tidak ada perubahan lokal) |
| Coolify application | `flexkas-production` — uuid `3sjrgloveqkqzir4fc6pgdhg` |
| Deployment ID | `1stwssg5lkjiiyrgvuttxec1` |
| Hasil deployment | `finished` |
| Image web | `3sjrgloveqkqzir4fc6pgdhg_web:f6c92adefae63f0acab957770a7c41d68a6489ce` |
| Image api | `3sjrgloveqkqzir4fc6pgdhg_api:f6c92adefae63f0acab957770a7c41d68a6489ce` |
| Image postgres | `flexkas-postgres:18.7` |

Deploy dilakukan lewat Coolify API (`POST /api/v1/deploy`), memakai token yang
sudah ada di VPS (`/root/.config/flexbox/coolify-api-token`). Token tidak
ditampilkan.

Diff `3c24f42..f6c92ad` **tidak mengubah** `src/`, `server/`, `docker/`,
`Dockerfile`, maupun `docker-compose.yml`; perubahannya aditif (data pemulihan
privat, dokumen, `scripts/import-legacy-selected.mjs`, `scripts/recovery/*`,
satu entri `package.json`). Karena itu risiko runtime deploy rendah.

---

## 2. Status container (setelah deploy)

| Container | Image | Status |
|---|---|---|
| `postgres-3sjr…-20261211T155344` | flexkas-postgres:18.7 | Up (healthy) |
| `api-3sjr…-20261211T155344` | …_api:f6c92ad… | Up (healthy) |
| `web-3sjr…-20261211T155344` | …_web:f6c92ad… | Up (healthy) |
| `migrate-3sjr…-20261211T155344` | …_migrate:f6c92ad… | Exited (0) — normal |

Log migrate: `Migration selesai. Diterapkan: 0; dilewati: 3.` (idempotent; schema
sudah ada, tidak ada DDL destruktif).

Persistent volume **dipertahankan**: `3sjrgloveqkqzir4fc6pgdhg_flexkas-postgres`
→ `/var/lib/postgresql`. Setelah redeploy, container baru memakai volume yang sama.

---

## 3. Database health

| Item | Nilai |
|---|---|
| Server | PostgreSQL 18.7 (Debian 18.7-1.pgdg12+5) |
| Database | `flexkas` |
| Role runtime API | `flexkas_api` (NOSUPERUSER, DML saja) |
| Role owner | `flexkas_owner` |
| Role migrate | `flexkas_migrator` (owner objek schema) |
| Role backup | `flexkas_backup` (pg_read_all_data) |
| Bootstrap | `flexkas_bootstrap` (superuser, tidak dipakai API) |
| Migration history | `0001`, `0002`, `0003` terpasang; checksum identik dengan DB lokal |
| API health | `/api/health/ready` → `{ok:true, database:flexkas, role:flexkas_api, version:18.7}` |

---

## 4. Backup

Semua di `/root/flexkas-backups` (0700, file 0600), di luar direktori repo.
Backup lama tidak dihapus.

| File | Ukuran | SHA-256 |
|---|---|---|
| `flexkas-prod-premigration-20261211T152418Z.dump` | 57.579 B | `11fb87637e84792e1d58fb3c6516fbe98315c99cae2d8430765944370708a692` |
| `flexkas-prod-postimport-pre-deploy-20261211T155247Z.dump` | 60.135 B | `317575abace5479270a5d4ae95911b63e9c7b3865fc8ba7ee2996eb0f15921ae` |

Keduanya format custom (`pg_dump -Fc -Z9`) dan diverifikasi dengan
`pg_restore -l` (13 entri TABLE DATA). Dibuat dengan role `flexkas_backup` lewat
unix socket container (auth trust lokal), sehingga tidak ada password yang
dibaca atau dicetak.

---

## 5. Verifikasi API (eksternal, https)

| Uji | Hasil |
|---|---|
| `GET /` | 200 `text/html` |
| `GET /manifest.webmanifest` | 200 |
| `GET /sw.js` | 200 `application/javascript` |
| `GET /reset-password.html` | 200 |
| `GET /api/health/live` | 200 |
| `GET /api/health/ready` | 200 |
| `GET /api/wallet` tanpa sesi | 401 |
| Bundel JS memuat `supabase` / `createClient` | tidak ada |
| Bundel JS memuat `127.0.0.1` / `localhost` | tidak ada |
| Route API di bundel | hanya same-origin `/api/*` |

---

## 6. Domain dan HTTPS

| Uji | Hasil |
|---|---|
| DNS A `flexkas.flexbox.web.id` | `217.216.146.40` |
| HTTPS `GET /` | 200, `Server: nginx/1.30.8` |
| HTTP → HTTPS | 302 → `https://flexkas.flexbox.web.id/` |
| Sertifikat | `CN=flexkas.flexbox.web.id`, issuer Let's Encrypt (`CN=YR2`), valid s/d 2027-03-09 |
| Cookie sesi | `HttpOnly; SameSite=Lax; Secure` |

Kendala gateway penyedia VPS sebelumnya ("Domain belum terhubung") **tidak lagi
muncul**: domain merespons HTTPS valid dari jaringan eksternal. Tidak ada
perubahan DNS atau konfigurasi Traefik/Coolify global yang dilakukan.

Catatan kecil: `manifest.webmanifest` dikirim sebagai
`application/octet-stream` (nginx tanpa MIME mapping `.webmanifest`). Browsers
tetap menerimanya; tidak memblokir PWA.

---

## 7. Pengujian fungsional

Login memakai kredensial akun yang sudah ada (password tidak pernah dicetak).

| Uji | Hasil |
|---|---|
| Login admin (fakhri) | 200 |
| `GET /api/auth/me` (sesi) | 200, profil `fakhri` |
| Login viewer (adit) | 200 |
| Viewer `PUT /api/wallet` | 403 |
| Origin asing `POST` | 403 |
| Logout | 200, sesi menjadi 401 |
| Add income (uji) | 200, revision +1, tx 39 |
| Add expense (uji) | 200, revision +1, tx 40 |
| Revisi basi (CAS) | 409 |
| Hapus transaksi uji | 200, kembali 38 tx, saldo baseline |

Transaksi uji diberi id `deploy-test-income` / `deploy-test-expense` dan sudah
dihapus. Dua baris `flex_transaction_events` yang otomatis dibuat trigger saat
uji juga dihapus (test-only), sehingga `flex_transaction_events` kembali 0.
`audit_events` memuat entri login/save wajar dari pengujian.

| Uji persistensi | Hasil |
|---|---|
| Restart `api` + `web` (postgres tidak disentuh) | keduanya healthy |
| Data setelah restart | 38 tx, 63 periode, 75 reminder, 5 push-test, revision utuh |
| Financial setelah restart | income 1.235.000 / expense 86.000 |

---

## 8. Masalah yang ditemukan

1. **TINGGI — data pemulihan privat ter-commit di Git.** Folder
   `FlexKas-Pemulihan-2026-12-10-PRIVATE/` (termasuk
   `flexkas-data-PRIVATE.json`) dilacak pada commit `f6c92ad` dan sudah ada di
   `origin/main` (repo GitHub publik). Ini melanggar aturan "jangan commit data
   privat". Perbaikan yang benar butuh rewrite history + rotasi kredensial →
   **butuh persetujuan owner** (lihat langkah manual).
2. **SEDANG — tidak ada scheduler reminder/notifikasi.** Endpoint cron
   `/api/internal/jobs/reminders` (dilindungi `CRON_SECRET`) ada, tetapi tidak
   ada scheduled task Coolify maupun cron host yang memanggilnya. Reminder &
   push notifikasi otomatis belum berjalan sampai scheduler dikonfigurasi.
3. **RENDAH — email pemulihan tidak terkirim.** `RECOVERY_DELIVERY_URL` kosong;
   API hanya mencatat warning. Reset password via email belum aktif.
4. **RENDAH — MIME `manifest.webmanifest`** `application/octet-stream`.

---

## 9. Langkah manual yang masih dibutuhkan

1. **Hapus data privat dari Git (butuh persetujuan, destruktif):**
   ```bash
   # Hentikan pelacakan + abaikan ke depan (aman, tidak ubah history):
   git rm -r --cached FlexKas-Pemulihan-2026-12-10-PRIVATE
   printf '\n# data pemulihan privat\nFlexKas-Pemulihan-2026-12-10-PRIVATE/\n' >> .gitignore
   git commit -m "chore(security): stop tracking private recovery data"
   ```
   Karena blob sudah ada di history publik, exposure hanya hilang penuh dengan
   `git filter-repo`/BFG + force-push (perlu koordinasi) dan **rotasi**
   kredensial apa pun yang ada di file tersebut. Jangan force-push tanpa
   persetujuan.
2. **Konfigurasikan scheduler** (Coolify Scheduled Task) yang memanggil
   `GET /api/internal/jobs/reminders` dengan header `Authorization` sesuai
   `CRON_SECRET`, mis. tiap 15 menit.
3. **Set `RECOVERY_DELIVERY_URL`** ke layanan email bila reset password ingin
   aktif.
4. Opsional: tambahkan MIME `.webmanifest` di `docker/nginx.conf`.

---

## 10. Definition of Done

- [x] Menggunakan latest `origin/main` (`f6c92ad`).
- [x] Deployment production memakai commit terverifikasi (image tag = SHA).
- [x] Backup PostgreSQL production berhasil + terverifikasi.
- [x] Persistent volume production dipertahankan (nama sama).
- [x] Data kas lokal direkonsiliasi ke VPS (lihat laporan migrasi).
- [x] Transaksi historis (38) tersedia di VPS.
- [x] Periode iuran (63) tersedia di VPS.
- [x] Pemasukan/pengeluaran/saldo sesuai (1.235.000 / 86.000 / 1.149.000).
- [x] Data anggota benar (5 akun, fakhri admin).
- [x] Reminder (75) & push-test limits (5) dipertahankan.
- [x] Frontend memakai backend VPS (same-origin `/api`).
- [x] Tidak ada Supabase di runtime production.
- [x] PostgreSQL VPS satu-satunya sumber data.
- [x] Login & session bekerja; hak akses bekerja.
- [x] Health checks berhasil.
- [x] Data tetap ada setelah restart.
- [x] Domain HTTPS berfungsi.
- [x] Dokumentasi deployment selesai.
- [ ] (Manual) Scheduler reminder/notifikasi + hapus data privat dari Git.
