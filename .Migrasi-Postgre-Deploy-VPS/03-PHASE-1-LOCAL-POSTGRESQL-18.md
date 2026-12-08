# 03 — Phase 1: Local PostgreSQL 18 Foundation

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


## Tujuan

Menyiapkan database development lokal pada PostgreSQL 18 Windows dan membangun schema PostgreSQL mandiri. Fase ini tidak mengubah production dan belum melakukan cutover data.

## Database lokal

- PostgreSQL server: 18 pada Windows.
- Management: pgAdmin 4.
- Database: `"FlexKas"` (quoted identifier, case-sensitive).
- Login role: `flexkas_app`.
- Host: `127.0.0.1`.
- Port: `5432`, kecuali hasil audit menunjukkan port lain.
- Encoding: UTF8.
- Schema: `public` atau schema khusus jika disetujui dan diterapkan konsisten.

Ikuti `09-LOCAL-POSTGRESQL-18-SETUP.md`. Jangan simpan password dalam folder dokumentasi.

## Desain schema target awal

Jangan menormalisasi wallet JSONB pada migrasi pertama. Pertahankan kompatibilitas bentuk state sambil melepaskan Supabase-specific auth references.

Objek konseptual minimum (final harus mengikuti hasil audit):

- `flex_members`: roster dan fixed access role.
- `app_users`: user login mandiri dan mapping member.
- `app_refresh_sessions`: hashed refresh token, expiry, revoked/rotation metadata.
- `flex_wallet`: satu row state JSONB, revision, updated_at, updated_by.
- `flex_push_subscriptions`: subscription per user/device.
- `flex_reminder_deliveries`: reminder claim/history per akun, periode, tanggal Jakarta.
- `flex_push_test_limits`: cooldown test push per user.
- `flex_transaction_events`: event transaksi atomik dengan wallet save.
- `flex_transaction_deliveries`: delivery claim/status per event/user.
- Audit/security events minimum sesuai threat model.

Agent dapat menambah tabel bila kebutuhan source code membuktikan perlu. Hindari duplikasi konsep.

## Mengganti object khusus Supabase

SQL existing memakai `auth.users`, `auth.uid()`, RLS, RPC, security definer functions, dan triggers. Pada PostgreSQL mandiri:

- Ganti FK `auth.users(id)` dengan FK ke `app_users(id)`.
- Identitas actor berasal dari session yang diverifikasi backend, bukan request body.
- Jangan meniru RLS dengan menerima `user_id` dari browser sebagai identitas.
- Authorization harus diperiksa backend pada setiap mutating request.
- Fakhri tetap admin; viewer tidak bisa menyimpan, walaupun memanggil API secara langsung.
- Jika stored procedure DB digunakan, threat model actor context harus terdokumentasi. Jangan menyatakan `SET LOCAL app.user_id` sebagai batas keamanan bila role runtime dapat mengatur nilainya sendiri.
- DB tidak diekspos ke frontend; hanya backend memegang DB credential.
- Trigger transaction events harus tetap berjalan di transaksi yang sama dengan wallet save.

## Migration framework

Pilih metode sederhana dan deterministik:

- SQL migration files dengan prefix nomor/timestamp.
- Tabel history, misalnya `schema_migrations`, dengan nama file dan checksum.
- Runner hanya menerapkan migration yang belum tercatat.
- Migration yang sudah dijalankan tidak diedit; buat migration baru untuk koreksi.
- Tentukan migration mana yang transactional dan pengecualiannya.
- Runner berhenti saat migration gagal; jangan melanjutkan dengan schema parsial.

## Database roles

Untuk development, `flexkas_app` non-superuser dapat dipakai sebagai owner database lokal. Untuk VPS, pisahkan:

- owner/migration role: dipakai saat deploy schema saja.
- runtime role: hak minimum untuk query/write aplikasi.
- backup role: hak backup terkontrol.

Backend tidak boleh menggunakan role `postgres`/superuser.

## Implementation tasks

1. Buat folder migration versioned.
2. Buat initial schema PostgreSQL murni.
3. Seed lima anggota tanpa password dan tanpa data pribadi sensitif.
4. Buat DB pool module menggunakan `DATABASE_URL`, SSL configurable, max connection limit, idle timeout, dan statement timeout bila sesuai.
5. Buat health check DB tanpa membocorkan connection string.
6. Buat migration runner idempotent dengan migration history/checksum.
7. Implementasikan repository snapshot/save memakai transaksi + `SELECT ... FOR UPDATE` + expected revision.
8. Tambahkan test integration PostgreSQL 18.
9. Tambahkan `.env.example` untuk `DATABASE_URL` placeholder saja.
10. Pastikan `.env.local`, `.local-data`, dump, backup, dan file keuangan tidak masuk Git.

## Constraint dan validasi yang perlu dipertahankan

Verifikasi terhadap SQL aktual saat Phase 0, lalu pertahankan:

- Tepat lima anggota.
- Satu admin tetap: Fakhri (`member_key='fakhri'`).
- Viewer tidak dapat menyimpan.
- Revision compare-and-swap.
- Validasi struktur state.
- ID transaksi tidak duplikat.
- Jenis transaksi hanya `income`/`expense`.
- Nominal valid dan positif.
- Saldo tidak negatif.
- Alokasi iuran menunjuk ke member/periode valid.
- Batas ukuran payload dan jumlah transaksi.

## Acceptance criteria

- [ ] PostgreSQL 18 lokal aktif dan dapat diakses pgAdmin.
- [ ] Database `FlexKas` dan role `flexkas_app` berhasil dibuat oleh owner.
- [ ] `DATABASE_URL` lokal berhasil digunakan backend.
- [ ] Initial migration berjalan pada DB kosong.
- [ ] Migration dijalankan ulang tanpa menggandakan schema/seed atau mengubah data tak terduga.
- [ ] FK target tidak lagi bergantung pada `auth.users`.
- [ ] Tidak ada `auth.uid()`/RLS Supabase dependency di schema target.
- [ ] Snapshot/save/revision conflict berjalan di PostgreSQL 18.
- [ ] Admin/viewer authorization test lulus.
- [ ] `npm test`, build, dan PG18 integration tests lulus.
- [ ] Tidak ada secret atau dump yang ikut ter-commit.

Jangan lanjut Phase 2 jika migration dan authorization test belum lulus.
