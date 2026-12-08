# 05 — Phase 3: Data Migration & Feature Parity

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Status: `BLOCKED` — tooling and synthetic pipeline complete; real Supabase export, PostgreSQL 18 rehearsal import, production reconciliation, and restore rehearsal await owner-provided source credentials and separate rehearsal databases. See `reports/PHASE-3-EXIT-REVIEW.md`.

## Tujuan

Memindahkan data aplikasi dari Supabase ke PostgreSQL lokal secara repeatable, dapat diaudit, dan dapat direkonsiliasi. Pastikan seluruh fitur FlexKas memiliki perilaku setara sebelum production VPS.

## Prinsip data

- Supabase production tetap sumber data resmi sampai cutover.
- Jangan edit/hapus source records selama ekspor.
- Simpan dump/export di lokasi privat yang tidak di-commit.
- Jangan mengirim dump, password, auth token, push endpoint/key, atau data finansial melalui chat publik.
- Pertahankan IDs/relationships jika memungkinkan.
- Import harus idempotent pada DB target kosong dan mendeteksi duplikasi.
- Buat reconciliation report untuk row counts, checksum/aggregate totals, dan orphan references.

## Inventory data minimum

Verifikasi daftar tabel dari semua migration aktual. Tabel yang diketahui pada baseline:

- `flex_members`
- `flex_profiles`
- `flex_wallet`
- `flex_push_subscriptions`
- `flex_reminder_deliveries`
- `flex_push_test_limits`
- `flex_transaction_events`
- `flex_transaction_deliveries`

Audit semua foreign key yang menunjuk `auth.users`. Ekspor mapping `auth.users.id` ke `flex_profiles.user_id` untuk konversi akun, tetapi jangan menyalin schema internal Auth mentah.

## Identitas akun dan password

- Pertahankan `member_key` sebagai identifier bisnis.
- Pertahankan UUID existing sebagai `app_users.id` bila aman dan konsisten, sehingga relasi user dapat dipetakan.
- Normalisasi login identifier dan cek unique.
- Jangan asumsikan password hash Supabase Auth kompatibel dengan Argon2id baru.
- Default aman: buat user target dengan `password_reset_required=true`, lalu jalankan reset credential terkontrol sesuai persetujuan owner.
- Jangan menampilkan password di migration report.
- Session Supabase lama tidak dipindahkan; target membuat session baru setelah login.
- Pastikan Fakhri tetap admin dan role tidak diambil dari client metadata.

## Export procedure

Agent menyusun runbook sesuai hak akses Supabase aktual. Pilih prosedur terverifikasi:

1. PostgreSQL dump dengan `--no-owner --no-privileges` dan scope yang telah diaudit; atau
2. SQL export/COPY per tabel aplikasi; atau
3. Dashboard CSV export jika jumlah data kecil dan tipe datanya tetap dipertahankan.

Jangan restore raw Supabase cluster dump ke PostgreSQL murni. Jangan ikutkan schema managed `auth`, `storage`, `realtime`, extensions, atau metadata platform kecuali ada desain khusus dan kebutuhan jelas.

Perhatikan tipe JSONB, `date`, `timestamptz`, UUID, `text[]`, dan encoding. `flex_wallet.state` tetap JSONB, bukan JSON string yang disimpan sebagai text.

## Import order konseptual

Urutan final mengikuti FK hasil audit:

1. `flex_members` atau seed roster; validasi fixed admin.
2. `app_users` dari mapping Auth/Profile; akun belum aktif login sampai reset password selesai.
3. `flex_wallet`, termasuk state/revision/updated_at/updated_by.
4. `flex_push_subscriptions` (pertimbangkan registrasi ulang jika perlu rotasi; jangan ubah diam-diam).
5. `flex_reminder_deliveries` dan `flex_push_test_limits`.
6. `flex_transaction_events` dan `flex_transaction_deliveries`.
7. Validasi FK, unique constraints, dan orphan rows.

Jangan migrasikan Supabase refresh session. Session target dibuat saat login pertama.

## Reconciliation checklist

Catat source dan target:

- Jumlah member (harus 5).
- Jumlah profiles dan kelengkapan `member_key` mapping.
- Jumlah wallet row (satu singleton jika schema tersebut tetap dipakai).
- Wallet revision.
- JSONB shape dan panjang array members/transactions/duesPeriods.
- Jumlah transaksi income dan expense.
- Total income, expense, opening balance, closing balance.
- Distribusi transaksi per bulan/tahun/kategori.
- Pembayaran iuran per member/periode, cicilan, lunas, lebih bayar.
- Jumlah event dan delivery per status.
- Jumlah push subscription per akun (hanya count, tidak tampilkan endpoint/key).
- Tanggal transaksi minimum/maksimum.
- Duplicate transaction IDs, invalid dates, orphan references, negative balance.

Buat `DATA-RECONCILIATION.md` tanpa data personal/nominal sensitif yang tidak diperlukan. Detail nominal hanya diserahkan kepada owner melalui saluran privat.

## Feature parity test

Gunakan `10-MIGRATION-MATRIX-ACCEPTANCE.md`. Minimal test:

- Kelima akun dapat login; hanya Fakhri dapat mutasi.
- Direct API write viewer ditolak.
- Stale revision menghasilkan conflict, bukan lost update.
- Validasi transaksi dan saldo negatif.
- Cicilan, bulk payment, bayar di muka, lebih bayar, tahun berganti.
- Excel import preview, mismatch rejection, cancel, success, backup restore.
- Laporan bulanan/tahunan dan CSV.
- Inbox dues/transaction notice/test push; duplicate send tidak terjadi.
- User tidak dapat membaca/menghapus subscription akun lain.
- PWA refresh, update, dan session flow berfungsi.

## Cutover rehearsal lokal

Lakukan rehearsal pada salinan data yang aman:

1. Ambil source export.
2. Import ke database lokal kosong.
3. Jalankan reconciliation.
4. Jalankan seluruh test.
5. Buat backup target lokal.
6. Restore backup ke database rehearsal terpisah.
7. Verifikasi row counts dan aggregate.
8. Catat durasi dan hambatan.

Jangan drop database development asli untuk rehearsal. Gunakan database temporary yang jelas namanya.

## Acceptance criteria

- [ ] Seluruh tabel aplikasi dari audit sudah dimigrasi atau pengecualian disetujui.
- [ ] Target tidak lagi bergantung ke `auth.users` atau schema internal Supabase.
- [ ] Account mapping lengkap dan tidak ada role escalation.
- [ ] Row counts dan financial aggregates cocok atau perbedaan disetujui.
- [ ] Financial features, Excel import, dan recovery lulus.
- [ ] Push/inbox parity lulus.
- [ ] Export/import dapat diulang pada target kosong.
- [ ] Backup/restore rehearsal lulus.
- [ ] Owner menyetujui reconciliation report sebelum Phase 4/5.
