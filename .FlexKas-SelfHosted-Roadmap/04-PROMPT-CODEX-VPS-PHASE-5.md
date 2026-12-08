# 04 — Prompt Codex VPS: Phase 5 — Deployment, Domain & Production Release

Jalankan hanya setelah Phase 3 dan Phase 4 benar-benar `PASS`, staging tervalidasi, serta owner menyetujui release.

---

# MASTER PROMPT — PHASE 5: FLEXKAS PRODUCTION RELEASE

Repository: `https://github.com/adityanurarif9-ai/FlexKas`  
Branch: `main`  
Production domain: `flexkas.flexbox.web.id`  
Platform: Coolify + Docker + Node.js + PostgreSQL 18  
Timezone: `Asia/Jakarta`

## Misi

Rilis aplikasi FlexKas baru ke VPS melalui Coolify dan domain resmi `flexkas.flexbox.web.id`. Ini fresh deployment dengan database baru, bukan migrasi data Supabase. Aplikasi lama tetap menjadi fallback/arsip selama periode transisi yang disetujui owner.

## A. Mandatory preflight

Jangan lanjut sebelum semua benar:

- Phase 3 `PASS`.
- Phase 4 `PASS`.
- Staging browser tests lulus.
- Backup database staging/production strategy siap.
- Restore drill berhasil.
- Production secrets tersimpan di Coolify.
- Five account bootstrap flow diuji.
- Owner menyetujui fresh start tanpa data transaksi Supabase lama.
- Owner menyetujui opening balance awal (jika bukan nol).
- Release commit SHA/tag ditentukan.
- Rollback plan dipahami.

Jika ada syarat gagal, tandai `BLOCKED`.

## B. Release candidate review

Pada local workspace:

```bash
git status --short --branch
git log -8 --oneline
git rev-parse main
npm test
npm run test:db
npm run build
```

Pastikan Coolify deploy dari SHA yang sama dengan hasil QA.

Jangan menggunakan unreviewed local changes.

## C. DNS verification

Domain:

```text
flexkas.flexbox.web.id
```

Sebelum mengubah DNS:
1. Baca konfigurasi DNS saat ini.
2. Periksa alamat IPv4 publik VPS yang benar-benar aktif melalui VPS/provider, bukan hanya screenshot lama.
3. Periksa record `A` untuk hostname `flexkas`.
4. Jika belum ada, usulkan/siapkan `A` record `flexkas` menuju IPv4 VPS yang telah diverifikasi.
5. Pertahankan record lain yang tidak berkaitan.
6. Jangan mengganti nameserver atau menghapus record zona.
7. Record alias `www.flexkas` hanya diubah jika owner meminta dan targetnya diverifikasi.
8. Verifikasi DNS resolution setelah perubahan.

Jangan menganggap screenshot panel DNS sebagai bukti bahwa record sudah propagasi.

Codex tidak boleh mengubah zona DNS tanpa akses registrar/panel dan otorisasi owner. Jika akses tidak ada, berikan instruksi manual dan tandai `NEEDS OWNER ACTION`.

## D. Coolify domain binding

Di Project `FlexKas`, environment production:
- Pilih web service sebagai public HTTP entrypoint.
- Set domain `https://flexkas.flexbox.web.id` pada service web dengan internal port Nginx (contoh 80; verifikasi actual Compose).
- API tetap private dan diakses Nginx melalui `/api`.
- PostgreSQL tidak diberi domain/public route.
- Pastikan proxy routing tidak mengekspos port API/DB.

Jika Coolify melakukan TLS issuance otomatis, verifikasi certificate chain, hostname, expiry, dan HTTP-to-HTTPS redirect.

Jangan menambahkan `:port` publik ke URL aplikasi.

## E. Production environment

Isi secret melalui Coolify secret/environment UI.

Pastikan:
- `NODE_ENV=production`.
- `APP_ORIGIN=https://flexkas.flexbox.web.id`.
- Allowed origins hanya domain resmi dan origin management yang memang diperlukan.
- Secure cookie aktif pada HTTPS.
- HttpOnly dan SameSite sesuai rancangan auth.
- `DATABASE_URL` menggunakan `flexkas_api`, bukan DB owner.
- `DATABASE_URL` memakai internal database hostname.
- VAPID private key tidak masuk bundle frontend.
- DB port tidak dipublikasikan.
- Recovery provider telah diuji atau recovery diberi status pending dengan jalur owner manual yang jelas.
- Scheduler/cron tidak aktif sebelum akun dan recipient disahkan.

## F. Fresh database bootstrap

Database produksi dimulai baru.

Jangan import/export data Supabase.

Jalankan migrations melalui migration role.

Seed roster lima anggota:
- Adit `viewer`.
- Rainer `viewer`.
- Kiandra `viewer`.
- Bima `viewer`.
- Fakhri `admin`.

Jalankan bootstrap akun dengan prosedur aman, tanpa default password bersama. Gunakan one-time activation/password setup. Jangan mengeluarkan credential ke deployment log.

Opening balance:
- Default state tidak boleh mengasumsikan nilai dari Supabase.
- Jika owner meminta opening balance awal, minta angka final yang disetujui dan catat sebagai initial opening balance baru dengan audit metadata.
- Jangan membuat transaksi historis palsu.

## G. Staging-to-production validation

Sebelum menerima pengguna:
- Login Fakhri.
- Login viewer test.
- Viewer read berhasil.
- Viewer write ditolak `403`.
- Admin write test berhasil pada test dataset yang ditandai dan dapat dibersihkan dengan prosedur aman.
- Stale revision ditolak `409`.
- Saldo negatif ditolak.
- Iuran weekly/partial/advance sesuai rules.
- Laporan bulanan/tahunan cocok dengan data test.
- Excel import preview/validation/backup berfungsi.
- Inbox/read/unread berfungsi.
- Recovery diuji.
- Push hanya diuji pada perangkat owner/test recipient.
- PWA install/refresh/service worker update berfungsi pada HTTPS.
- API tidak cache response auth/wallet.
- Restart web/API tidak menghilangkan data.
- Restart PostgreSQL container tidak menghilangkan data volume.

Jangan mengirim reminder atau push sungguhan ke anggota sebelum owner menyetujuinya.

## H. Cutover

Karena tidak membawa data lama, cutover adalah pengalihan pengguna ke aplikasi baru, bukan sinkronisasi database.

Prosedur:
1. Umumkan bahwa aplikasi baru memulai database baru.
2. Pastikan semua anggota memahami data historis lama tidak muncul otomatis.
3. Pastikan akun baru telah diaktivasi.
4. Pastikan owner menyetujui opening balance.
5. Ambil backup awal PostgreSQL production.
6. Aktifkan domain pada web service.
7. Jalankan smoke tests melalui domain HTTPS.
8. Aktifkan push dan scheduler hanya setelah konfigurasi valid.
9. Owner menyetujui pengguna mulai mencatat data di sistem baru.
10. Pertahankan aplikasi Supabase lama sebagai arsip/fallback read-only sesuai kebijakan owner.

Jangan menjalankan dua database sebagai writable source of truth untuk data kas yang sama.

## I. Rollback

Jika aplikasi baru gagal:
- Hentikan mutating traffic ke PostgreSQL baru bila integritas diragukan.
- Ambil backup/snapshot sebelum repair jika aman.
- Karena database lama tidak disinkronkan, jangan berpura-pura bahwa transaksi baru otomatis ada di Supabase.
- Jika kembali ke aplikasi lama, umumkan bahwa data yang tercatat di sistem baru setelah cutover harus diekspor/direkonsiliasi secara manual sebelum dipakai di sistem lama.
- Jangan menghapus database baru.
- Jangan restore backup menimpa production tanpa approval.
- Owner menetapkan sistem mana yang menjadi source of truth.

## J. Operations handover

Buat:

```text
.FlexKas-SelfHosted-Roadmap/reports/PHASE-5-PRODUCTION-RELEASE.md
.FlexKas-SelfHosted-Roadmap/reports/PRODUCTION-POST-CUTOVER-CHECKLIST.md
.FlexKas-SelfHosted-Roadmap/reports/PRODUCTION-ROLLBACK-RECORD.md
.FlexKas-SelfHosted-Roadmap/reports/OWNER-HANDOVER.md
```

Sertakan:
- Release commit SHA.
- Coolify project/resource names (bukan credential).
- Domain + TLS status.
- Database name/engine/version (tanpa URL/password).
- Runtime DB role.
- Backup timestamp/checksum/retention (tanpa file backup).
- Account activation status tanpa password.
- Healthcheck status.
- Scheduler/push status.
- Known limitations.
- Cara restore dan restart yang sudah diuji.
- Contact/owner actions.

## K. Git

Setiap perubahan kode/config besar harus di-commit dan di-push normal ke `main` setelah test. Jangan commit secrets atau data. Deployment wajib mencatat SHA yang di-deploy.

## Phase 5 exit gate

`PASS` hanya bila domain HTTPS valid, semua container healthy, DB private-only/persistent, runtime least-privilege, login/roles/transactions/dues/reports/import/recovery/notifications/PWA diuji, backup/restore tervalidasi, owner menerima fresh-start policy, dan owner menyetujui production release.
