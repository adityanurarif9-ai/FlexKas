# 09 — Membuat Database FlexKas pada PostgreSQL 18 Windows

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


## Tujuan

Panduan manual membuat database development bernama `FlexKas` pada PostgreSQL 18 Windows yang sudah terpasang dan dikelola dengan pgAdmin 4.

> Dokumen ini hanya membuat role dan database kosong. Schema aplikasi dibuat oleh migration pada Phase 1. Dokumen ini tidak membuat/mengubah database Supabase atau VPS.

## 1. Setting

| Setting | Nilai |
|---|---|
| PostgreSQL | 18.x |
| Database | `"FlexKas"` (quoted, case-sensitive) |
| Login role | `flexkas_app` |
| Host | `127.0.0.1` |
| Port | `5432` (gunakan port aktual bila berbeda) |
| Encoding | UTF8 |
| Owner database | `flexkas_app` |

Password role diberikan terpisah oleh owner. Ganti placeholder `REPLACE_WITH_PASSWORD_FROM_OWNER` sebelum menjalankan SQL. Jangan tulis password ke folder dokumentasi, file SQL yang akan di-commit, screenshot, atau chat grup.

## 2. Periksa PostgreSQL 18

1. Buka pgAdmin 4.
2. Expand `Servers` dan pilih server PostgreSQL 18 yang benar.
3. Pastikan server online dan versi server 18.x.
4. Klik kanan database bawaan `postgres` → **Query Tool**.
5. Pastikan koneksi Query Tool memakai akun admin/superuser yang berwenang membuat role dan database.

Jangan gunakan koneksi `FlexBoard Local` kecuali owner sudah memastikan itu server PostgreSQL 18 yang dimaksud. Jangan menaruh FlexKas ke database FlexBoard yang sudah berisi project lain.

## 3. Buat role login

Jalankan satu kali pada Query Tool yang terhubung ke database `postgres`:

```sql
CREATE ROLE flexkas_app
WITH
  LOGIN
  PASSWORD 'REPLACE_WITH_PASSWORD_FROM_OWNER'
  NOSUPERUSER
  NOCREATEDB
  NOCREATEROLE
  NOINHERIT;
```

Jika role `flexkas_app` sudah ada, jangan jalankan `CREATE ROLE` lagi. Periksa pemilik dan hak role. Jika terbukti role itu khusus FlexKas dan password perlu disetel ulang, gunakan `ALTER ROLE flexkas_app WITH PASSWORD '...';` dengan persetujuan owner.

## 4. Buat database FlexKas

Jalankan statement berikut **secara terpisah**. `CREATE DATABASE` tidak boleh dijalankan di dalam `BEGIN/COMMIT` transaction:

```sql
CREATE DATABASE "FlexKas"
  WITH
  OWNER = flexkas_app
  ENCODING = 'UTF8'
  TEMPLATE = template0;
```

Nama memakai identifier quoted supaya kapitalisasi persis seperti permintaan. Karena case-sensitive, gunakan `FlexKas` persis pada connection string. Jika owner memilih konvensi PostgreSQL lowercase, gunakan `flexkas` secara konsisten dan jangan membuat dua database untuk satu environment.

## 5. Verifikasi

1. Klik kanan `Databases` → Refresh.
2. Pastikan database `FlexKas` terlihat.
3. Klik kanan database `FlexKas` → Query Tool.
4. Jalankan:

```sql
SELECT
  current_database() AS database_name,
  current_user AS connected_role,
  version() AS server_version;

SHOW server_version;
SHOW server_encoding;
```

Ekspektasi:

- `database_name` = `FlexKas`.
- `connected_role` = `flexkas_app` setelah terhubung dengan role tersebut.
- `server_version` menunjukkan PostgreSQL 18.x.
- Encoding UTF8.

Verifikasi privilege role melalui koneksi admin:

```sql
SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolcanlogin
FROM pg_roles
WHERE rolname = 'flexkas_app';
```

`rolsuper`, `rolcreatedb`, `rolcreaterole` harus `false`; `rolcanlogin` harus `true`.

## 6. Buat koneksi pgAdmin untuk aplikasi

Buat server registration baru:

- Name: `FlexKas Local`
- Host: `127.0.0.1`
- Port: `5432` atau port aktual PostgreSQL 18
- Maintenance database: `FlexKas`
- Username: `flexkas_app`
- Password: password yang diberikan owner
- Save password hanya jika perangkat privat dan terlindungi

Gunakan koneksi ini untuk pemeriksaan database aplikasi. Untuk membuat role/database, gunakan koneksi admin yang berwenang.

## 7. DATABASE_URL lokal

Simpan pada `.env.local` di root repository; jangan commit:

```dotenv
DATABASE_URL=postgresql://flexkas_app:URL_ENCODED_PASSWORD@127.0.0.1:5432/FlexKas
```

Password harus URL-encoded jika memuat karakter khusus. Jangan mengubah password agar cocok dengan URL; encode komponennya sesuai standar URL. Backend harus membaca secret melalui environment.

Jika backend dijalankan langsung pada Windows, `127.0.0.1` benar. Jika berjalan di container, `127.0.0.1` menunjuk ke container itu sendiri; gunakan hostname database service pada private Docker network.

## 8. Troubleshooting

- `password authentication failed`: periksa host, port, username, password, dan `pg_hba.conf`; jangan mematikan authentication.
- `role already exists`: periksa role sebelum alter; jangan mengambil alih role project lain.
- `database already exists`: jangan drop. Periksa schema/data dan minta persetujuan sebelum reset.
- `permission denied`: pastikan admin PostgreSQL berhak membuat role/database.
- `connection refused`: verifikasi service PostgreSQL 18 Windows, port, dan status server.
- Jika port bukan 5432, gunakan port aktual di pgAdmin dan `DATABASE_URL`.

## 9. Keamanan

- Jangan membuka PostgreSQL lokal ke jaringan publik.
- Jangan gunakan superuser `postgres` sebagai runtime backend.
- Jangan commit `.env.local` atau file credential.
- Jangan gunakan password development ini di VPS.
- Password production harus berbeda dan disimpan melalui Coolify secrets.
