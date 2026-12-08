# 07 — Phase 5: Deployment, Cutover, dan Rollback

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


## Tujuan

Merilis FlexKas mandiri ke production VPS dengan downtime terkendali, data terverifikasi, dan jalur rollback yang jelas.

## Pre-deployment freeze

Sebelum deploy production:

- Pastikan Phase 0–4 berstatus PASS.
- Tentukan release commit/tag.
- Minta persetujuan owner atas jadwal dan potensi downtime.
- Pastikan backup Supabase serta backup target VPS tersedia.
- Pastikan staging sama dengan kandidat release.
- Pastikan environment variable production lengkap tanpa mengungkap nilainya.
- Pastikan scheduler staging off atau diarahkan ke test recipients.
- Siapkan pengumuman maintenance kepada pengguna.

## Deploy sequence

1. Build frontend dan backend dari commit yang sama.
2. Deploy API dalam keadaan belum menerima public traffic.
3. Jalankan migration menggunakan migration role.
4. Verifikasi `/api/health/ready`.
5. Import data final ke PostgreSQL production.
6. Jalankan count checks, integrity checks, dan financial reconciliation.
7. Buat backup target setelah import sebelum menerima write.
8. Deploy frontend yang menunjuk ke API baru.
9. Jalankan smoke tests memakai akun test yang disetujui.
10. Pastikan Fakhri admin dan empat lainnya viewer.
11. Verifikasi read/write, revision conflict, iuran, laporan, dan inbox.
12. Aktifkan push hanya setelah validasi recipient.
13. Aktifkan scheduler/cron paling akhir.
14. Alihkan domain/proxy ke release baru.
15. Owner menyetujui cutover.

## Write freeze dan final sync

Karena wallet disimpan dalam satu snapshot JSONB, hindari ekspor awal/final saat pengguna masih menulis tanpa mekanisme CDC.

Prosedur yang dianjurkan:

1. Umumkan maintenance/write freeze.
2. Blokir mutating requests pada aplikasi lama atau aktifkan read-only mode yang sudah diuji.
3. Konfirmasi tidak ada save request yang sedang berjalan.
4. Ambil final consistent export dari Supabase.
5. Import ke PostgreSQL target.
6. Jalankan reconciliation.
7. Catat source revision dan target revision.
8. Jika cocok, lanjutkan cutover.

Jika write freeze tidak dapat diterima, agent harus merancang dan menguji CDC/dual-write dengan idempotency, ordering, retry, conflict resolution, dan reconciliation. Jangan improvisasi dual-write sederhana.

## Smoke test production

Gunakan akun test/owner yang disetujui. Jangan membuat transaksi dummy yang tampak seperti data finansial nyata. Jika membuat test data, beri penanda dan hapus dengan prosedur aman setelah test.

- Login/logout/refresh.
- Fakhri membaca dan membuat transaksi test.
- Viewer dapat membaca tetapi write ditolak `403`.
- Stale revision ditolak `409`.
- Saldo negatif ditolak.
- Iuran mingguan dan status pembayaran benar.
- Laporan/CSV cocok dengan data.
- Inbox tersedia.
- Push subscribe/test hanya ke device test.
- Cron dengan secret valid berhasil; secret salah ditolak.
- PWA update/refresh berfungsi.
- Restart API/DB dalam maintenance tidak menghilangkan data.

## Rollback trigger

Pertimbangkan rollback jika:

- Reconciliation row count/aggregate tidak cocok.
- Hak akses admin/viewer salah.
- Ada transaksi hilang/terduplikasi.
- Login/session tidak aman atau gagal sistemik.
- Wallet save/revision concurrency gagal.
- Database corrupt atau backup restore tidak valid.
- API/PWA tidak stabil dan tidak dapat diperbaiki dalam release window.

## Rollback procedure

1. Hentikan mutating traffic pada aplikasi baru.
2. Catat waktu cutover dan perubahan yang mungkin sudah masuk DB baru.
3. Jangan otomatis mengarahkan kembali ke Supabase jika sistem baru sudah menerima write; data baru akan hilang dari source lama.
4. Ekspor/rekonsiliasi seluruh transaksi dan perubahan sejak cutover.
5. Pilih: perbaiki forward, atau merge/replay perubahan baru ke source lama setelah skema/mapping diverifikasi.
6. Restore app/domain ke versi lama hanya setelah dipastikan tidak ada data tertinggal.
7. Tetapkan satu source of truth; jangan biarkan dua DB sama-sama writable.
8. Owner menyetujui rollback dan menerima reconciliation report.

## Stabilization

- Pertahankan Supabase lama read-only/retained sesuai keputusan owner.
- Pantau error API, auth failures, DB connections, locks, slow queries, disk, memory, backup, push failures, dan cron.
- Lakukan backup setelah cutover dan sesuai jadwal.
- Jalankan reconciliation pasca-cutover pada waktu yang disepakati.
- Jangan menonaktifkan Supabase sebelum retention period dan sign-off owner.

## Acceptance criteria

- [ ] Release commit/image version tercatat.
- [ ] Final export dilakukan setelah write freeze terverifikasi.
- [ ] Reconciliation source-target cocok.
- [ ] Login dan authorization benar.
- [ ] Wallet write/revision/event benar.
- [ ] Iuran, laporan, import, inbox, push, dan PWA diuji.
- [ ] Scheduler aktif hanya setelah validasi.
- [ ] Backup final dan restore point tercatat.
- [ ] Rollback decision tree disetujui owner.
- [ ] Tidak ada dua writable source of truth.
- [ ] Owner menyetujui release production.
