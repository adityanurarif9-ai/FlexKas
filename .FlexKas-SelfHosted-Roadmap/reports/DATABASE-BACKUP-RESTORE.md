# DATABASE-BACKUP-RESTORE — FlexKas

**Tanggal:** 2026-12-09 (UTC)
**Database:** `flexkas` (PostgreSQL 18.7) di volume `3sjrgloveqkqzir4fc6pgdhg_flexkas-postgres`

---

## 1. Backup yang ada

Lokasi di host VPS: `/root/flexkas-backups/` (di luar volume DB).

| File | Ukuran | Status |
|---|---|---|
| `flexkas-pre-replacement-20261208T210315Z.dump` | 53,9 K | **dipakai untuk rehearsal** |
| `flexkas-pre-replacement-20261208T204211Z.dump` | 53,9 K | backup pra-perubahan (lebih awal) |
| `flexkas-20261208T194604Z.sql.gz` | 9,2 K | snapshot teks awal |

**Backup utama:**
```
/root/flexkas-backups/flexkas-pre-replacement-20261208T210315Z.dump
sha256  b245c8008ca2c1a8306c8095d825640be0c05ff5c9e53dcef98856592b0c6b78
```
Diambil **sebelum** penggantian kredensial, memakai role read-only `flexkas_backup`, izin `0600`.

## 2. Verifikasi TOC

```
pg_restore -l  →  exit 0, 118 entri
13 entri TABLE DATA
Tabel kritis (app_users, flex_members, app_refresh_sessions, app_password_reset_tokens,
audit_events, flex_wallet, schema_migrations) hadir semua
```
**PASS.**

## 3. Restore rehearsal (dijalankan sesi ini)

Prosedur: restore ke database sekali-pakai, verifikasi, lalu hapus. **Produksi tidak disentuh.**

```
docker cp <dump> <postgres>:/tmp/rehearsal.dump
psql -U flexkas_bootstrap -d postgres -c "CREATE DATABASE flexkas_restore_rehearsal;"
pg_restore -U flexkas_bootstrap -d flexkas_restore_rehearsal --no-owner --no-privileges /tmp/rehearsal.dump
   → pg_restore_exit = 0 (tanpa error)
```

Hasil verifikasi data ter-restore:

| Pemeriksaan | Nilai | Status |
|---|---|---|
| Tabel `public` | 13 | PASS |
| `schema_migrations` | 3 | PASS |
| `flex_members` | 5 | PASS |
| `app_users` | 5 | PASS |
| Hash Argon2id (`$argon2id$…`) | 5 | PASS |
| `flex_wallet` | 1 baris | PASS |

Lalu: `DROP DATABASE flexkas_restore_rehearsal;` (dihapus). Database tersisa hanya `flexkas`. **PASS.**

## 4. Kesiapan backup cepat

- Role `flexkas_backup` ada (NOSUPERUSER) dengan `pg_read_all_data` → untuk backup rutin.
- Direktori backup berada di host, bukan dalam volume DB.

## 5. Keterbatasan (jujur)

| Item | Status |
|---|---|
| Restore ke DB sementara | **PASS** |
| Checksum + timestamp tercatat | **PASS** |
| Restore penuh ke produksi | TIDAK dilakukan (dilarang sebagai uji) |
| Backup offsite (luar VPS) | **NEEDS OWNER ACTION** — belum ada storage offsite; backup hanya di `/root/flexkas-backups/` pada VPS yang sama |
| Jadwal backup otomatis | **NEEDS OWNER ACTION** — belum ada Coolify Scheduled Database Backup untuk FlexKas |
| Uji restore berkala | disarankan |

## 6. Kesimpulan

Backup ada, valid, dan **berhasil di-restore** ke database sementara. Reliabilitas backup **terbukti** untuk satu siklus. Offsite & penjadwalan otomatis masih perlu tindakan owner.
