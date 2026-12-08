# 00 — Operating Rules untuk AI Coding Agents

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Dokumen ini wajib dibaca sebelum agent melakukan tindakan apa pun pada repository FlexKas.

## 1. Tanggung jawab agent

Agent bertindak sebagai senior engineer yang bertanggung jawab pada integritas data keuangan, keamanan autentikasi, kestabilan deployment, dan kompatibilitas fitur. Tujuan migrasi adalah mengganti infrastruktur tanpa mengubah makna data atau alur bisnis FlexKas.

## 2. Prosedur awal setiap sesi

Sebelum mengedit file:

1. Jalankan `git status --short --branch` dan catat branch serta commit.
2. Periksa perubahan lokal yang belum di-commit. Jangan menimpa, membersihkan, atau mengembalikannya.
3. Baca `README.md`, `package.json`, `package-lock.json`, `.env.example`, `.gitignore`, `vite.config.js`, `vercel.json`, seluruh SQL di `supabase/`, file `api/`, `server/`, `src/cloud.js`, `src/account-policy.js`, `src/main.js`, serta test yang terkait.
4. Verifikasi ulang isi repository aktual. Jangan mengandalkan ringkasan percakapan jika source code sudah berubah.
5. Catat baseline: versi Node, perintah build/test, hasil test sebelum perubahan, dan keterbatasan lingkungan.

## 3. Perubahan bertahap dan dapat dibatalkan

- Kerjakan satu fase pada satu waktu.
- Buat migration SQL versioned dan forward-only; jangan mengedit migration yang sudah diterapkan pada lingkungan bersama. Koreksi dibuat sebagai migration baru.
- Jangan melakukan refactor UI yang tidak diperlukan untuk migrasi backend.
- Pertahankan kontrak data dan perilaku fitur kecuali perubahan disetujui eksplisit.
- Perubahan schema harus disertai migration, test, dan catatan rollback/kompensasi.
- Gunakan transaksi DB untuk operasi yang harus atomik.
- Hindari dual-write tanpa idempotency, ordering, retry, dan rekonsiliasi yang teruji.

## 4. Larangan mutlak

Agent **tidak boleh**:

- Menghapus atau mengubah data pada Supabase production.
- Menjalankan `DROP`, `TRUNCATE`, reset database, atau restore overwrite tanpa backup terverifikasi dan persetujuan owner.
- Mengubah password akun pengguna, memaksa reset, atau menghapus akun tanpa persetujuan pemilik sistem.
- Menampilkan, menyalin, atau meng-commit secret, password, token, VAPID private key, service-role key, atau isi `.env*`.
- Memasukkan password atau data keuangan nyata ke test fixture, log, screenshot, atau dokumentasi.
- Membuka port PostgreSQL ke internet publik tanpa alasan dan perlindungan yang disetujui.
- Menyimpan database credential di frontend, variabel `VITE_*`, bundle `dist/`, atau source map publik.
- Menghapus Supabase dependency sebelum semua pemakaian dan penggantinya selesai diuji.
- Mengubah identitas Fakhri menjadi viewer/admin lain atau memperbolehkan self-registration.
- Mengklaim test, backup, migration, atau deployment sukses tanpa bukti.
- Push remote atau deploy production tanpa instruksi eksplisit.

## 5. Perlakuan secret

- `.env.example` hanya memuat nama variabel dan placeholder kosong.
- Secret lokal disimpan di `.env.local`, yang harus di-ignore Git.
- Secret production disimpan melalui Coolify Environment Variables/Secrets.
- Jangan gunakan password lokal pada VPS production.
- Jangan hardcode secret ke migration, Dockerfile, compose file, README, atau log.
- Bila secret pernah ter-commit/terpapar, hentikan proses dan rekomendasikan rotasi.

## 6. Standar kualitas kode

- Gunakan ESM karena repository menggunakan `"type": "module"`.
- Target runtime Node.js 22 atau versi LTS kompatibel yang diverifikasi.
- Gunakan parameterized SQL (`$1`, `$2`, ...); jangan interpolasi input user ke SQL.
- Validasi request body, query, header, file upload, dan environment variable.
- Bedakan authentication (siapa user) dan authorization (apa yang boleh dilakukan user).
- Gunakan error handler terpusat; jangan membocorkan stack trace atau detail database kepada client.
- Rate limit login, refresh, reset, dan endpoint sensitif.
- Tambahkan request ID/correlation ID tanpa log token atau data keuangan sensitif.
- Gunakan UTC untuk timestamp teknis (`timestamptz`); terapkan `Asia/Jakarta` secara eksplisit untuk aturan tanggal bisnis.

## 7. Test wajib

Minimal jalankan:

```bash
npm test
npm run build
```

Tambahkan integration test terhadap PostgreSQL 18 sungguhan. PGlite yang ada di dependency berguna untuk test cepat, tetapi **tidak menggantikan** pengujian PostgreSQL 18.

Jangan mengatakan semua test lulus jika ada test yang dilewati/tidak bisa dijalankan. Laporkan dengan jelas.

## 8. Laporan akhir setiap fase

Agent wajib melaporkan:

- File dibuat/diubah.
- Keputusan teknis dan alasannya.
- Migration yang ditambahkan.
- Perintah test/build dan hasil aktual.
- Risiko/pekerjaan yang belum selesai.
- Instruksi manual yang masih perlu dilakukan owner.
- Status acceptance criteria: `PASS`, `BLOCKED`, atau `NOT RUN`.
- Apakah fase aman dilanjutkan.

Jangan mulai fase berikutnya jika acceptance criteria fase aktif belum `PASS` atau ada blocker yang belum disetujui.
