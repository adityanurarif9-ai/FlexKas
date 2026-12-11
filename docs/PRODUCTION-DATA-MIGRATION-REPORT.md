# FlexKas — Production Data Migration Report

Tanggal: 2026-12-11
Target: PostgreSQL 18 production di VPS FlexBox (`flexkas` @ 217.216.146.40)
Sumber: `FlexKas-Pemulihan-2026-12-10-PRIVATE/flexkas-data-PRIVATE.json`

Data pemulihan tidak disalin ke dokumen ini. Tidak ada password, token, atau
identitas sensitif yang ditulis.

---

## 1. Ringkasan

Migrasi memindahkan **hanya tujuh grup data pemulihan** ke database production
yang sudah ada, secara additive (tidak menimpa, tidak menghapus):

1. Transaksi kas (38)
2. Periode iuran (63) — sudah identik dengan seed production
3. Reminder deliveries legacy (75)
4. Push-test limits (5)
5. Pemasukan (derivasi) — Rp1.235.000
6. Pengeluaran (derivasi) — Rp86.000
7. Saldo akhir (derivasi) — Rp1.149.000

Tidak diimpor: akun, password hash, profil, sesi, reset token, subscriptions,
transaction events, audit events.

---

## 2. Rekonsiliasi sebelum vs sesudah

| Data | Sumber lokal | VPS sebelum import | VPS sesudah import |
|---|---:|---:|---:|
| Transaksi | 38 | 0 | **38** |
| Periode iuran | 63 | 63 | **63** |
| Reminder legacy | 75 | 0 | **75** |
| Push-test limits | 5 | 0 | **5** |
| Pemasukan | 1.235.000 | 0 | **1.235.000** |
| Pengeluaran | 86.000 | 0 | **86.000** |
| Saldo | 1.149.000 | 0 | **1.149.000** |
| Revision wallet | 2 (lokal) | 1 | **2 (saat import)** |
| `flex_transaction_events` | 0 | 0 | **0** |

Setelah pengujian fungsional (add/remove transaksi uji) revision menjadi 5,
jumlah transaksi tetap 38, saldo tetap 1.149.000, `flex_transaction_events`
kembali 0 (event uji dihapus).

VPS sebelum import dalam keadaan *seed-only*: wallet revision 1, 0 transaksi,
63 periode, 0 reminder, 0 push-test, 5 akun. Karena tidak ada data transaksi
production sebelumnya, tidak ada konflik atau data yang lebih baru untuk
dipertahankan.

---

## 3. Verifikasi integritas

| Uji | Hasil |
|---|---|
| Set ID transaksi VPS == sumber | 38 == 38, himpunan identik |
| Periode iuran VPS == sumber | kanonik identik (63) |
| Rentang tanggal transaksi | 2026-11-02 … 2026-12-03 |
| Reminder per anggota | adit 13, bima 25, kiandra 20, rainer 17 (total 75, semua `sent`) |
| Akun tidak tersentuh | 5 akun tetap, UUID production tidak berubah |
| Trigger `flex_wallet_transaction_events` | tetap aktif (`tgenabled=O`) |
| Idempotensi (jalankan ulang) | `UPDATE 0`, `INSERT 0 0`, revision tidak berubah |

Reminder & push-test dipetakan **berdasarkan `member_key`**: UUID Supabase di
sumber → `member_key` (dari `profiles`) → `app_users.id` production. UUID akun
production berbeda dari sumber dan sengaja tidak dipaksakan.

---

## 4. Mekanisme importer

File: `scripts/migration/production-import.mjs`

Desain:
- **Tidak** terhubung ke database. Menghasilkan satu skrip SQL self-contained dari
  file privat, sehingga tidak bisa "salah konek" ke PostgreSQL lokal dan tidak
  butuh password database.
- Dijalankan di container PostgreSQL lewat unix socket (auth trust lokal) sebagai
  `flexkas_migrator` (owner objek schema) — **bukan** `flexkas_api`, **bukan**
  superuser.
- `--mode=dry-run` (default) menjalankan seluruh pekerjaan lalu `ROLLBACK`;
  `--mode=apply` menjalankan lalu `COMMIT`.
- Satu transaksi PostgreSQL. Validasi keras di `DO` block; kegagalan apa pun
  me-`RAISE EXCEPTION` → rollback otomatis.
- Merge transaksi hanya yang `id`-nya belum ada; `jsonb_set` mempertahankan
  struktur state JSON yang valid; `revision + 1` hanya bila benar-benar ada
  transaksi baru.
- Trigger notifikasi **dimatikan sementara** saat update wallet agar tidak
  membuat `flex_transaction_events` palsu / notifikasi transaksi lama.
- Reminder & push-test memakai `ON CONFLICT DO NOTHING` (idempotent).
- Tidak menyentuh `app_users` (hanya `SELECT`), tidak membuat/menghapus akun.

Perintah operasional (ringkas):
```
node scripts/migration/production-import.mjs --mode=dry-run --out=prod-import-dry.sql
node scripts/migration/production-import.mjs --mode=apply   --out=prod-import-apply.sql
# di VPS:
docker exec -i <pg> psql -U flexkas_migrator -d flexkas -v ON_ERROR_STOP=1 -v apply=0 -f - < prod-import-dry.sql
```

Script lama `scripts/import-legacy-selected.mjs` **tidak diubah**; proteksi
localhost-nya tetap utuh. Importer production terpisah, sesuai kebutuhan.

---

## 5. Bukti dry-run dan apply

Dry-run (rollback):
```
BEFORE  {revision:1, transactions:0, dues_periods:63, reminders:0, push_tests:0, transaction_events:0}
AFTER   {revision:2, transactions:38, income:1235000, expense:86000, reminders:75, push_tests:5, transaction_events:0}
NOTICE  VALIDATION OK        →  ROLLBACK
```

Apply (commit): BEFORE sama, AFTER sama, `VALIDATION OK`, `COMMITTED`.

Re-run apply (idempotensi):
```
BEFORE {revision:2, transactions:38, reminders:75, push_tests:5}
UPDATE 0 · INSERT 0 0
AFTER  {revision:2, transactions:38, ...}   COMMITTED
```

---

## 6. Backup sebelum migrasi

`/root/flexkas-backups/flexkas-prod-premigration-20261211T152418Z.dump`
(SHA-256 `11fb8763…08a692`, 57.579 B, custom -Fc, terverifikasi `pg_restore -l`).
Backup kedua dibuat setelah import, sebelum deploy:
`flexkas-prod-postimport-pre-deploy-20261211T155247Z.dump`
(SHA-256 `317575ab…5921ae`). Backup lama (8 Des) dipertahankan.

---

## 7. Catatan keamanan

- Tidak ada credential/secret di file ini atau di importer.
- Importer tidak menulis password akun dan tidak mengganti identitas.
- Data finansial pemulihan tetap lokal; tidak dimasukkan ke dokumen laporan.
- **Temuan penting:** sumber privat `flexkas-data-PRIVATE.json` ternyata sudah
  ter-commit di `origin/main` (lihat laporan deployment, bagian masalah). Ini
  harus ditangani terpisah karena menyangkut history Git publik.
