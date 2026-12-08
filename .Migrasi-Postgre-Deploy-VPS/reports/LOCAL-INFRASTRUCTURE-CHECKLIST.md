# LOCAL INFRASTRUCTURE CHECKLIST (Windows + PostgreSQL 18)

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Diperiksa otomatis dari environment agent pada 2026-12-07.

## 1. Hasil pemeriksaan aktual

| Item | Hasil | Status |
|---|---|---|
| OS | Windows | ✅ |
| Node.js | `v26.13.0` | ✅ |
| npm | `11.20.0` | ✅ |
| PostgreSQL binary | `C:\Program Files\PostgreSQL\18` | ✅ |
| PostgreSQL versi | `psql (PostgreSQL) 18.6` | ✅ |
| Service | `postgresql-x64-18` Running | ✅ |
| Port TCP | `127.0.0.1:5432` accepting connections | ✅ |
| `psql` di PATH | **tidak** — gunakan path penuh `C:\Program Files\PostgreSQL\18\bin\` | ⚠️ |
| pgAdmin 4 | terpasang (sesuai laporan owner); tidak diverifikasi agent | ⚠️ |
| Database `FlexKas` | **belum diverifikasi** (butuh kredensial) | ⛔ |
| Role `flexkas_app` | **belum diverifikasi** (butuh kredensial) | ⛔ |
| `.env.local` | belum ada | ⛔ |
| `.local-data/` | belum ada | — |
| `pg_hba.conf` | `scram-sha-256` untuk local & 127.0.0.1 | ✅ (aman) |
| `DATABASE_URL` | belum diset | ⛔ |

## 2. Perintah verifikasi (owner/admin)

```powershell
$bin = "C:\Program Files\PostgreSQL\18\bin"
& "$bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -d postgres -c "SELECT version();"
& "$bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -d postgres -c "SELECT rolname,rolsuper,rolcreatedb,rolcanlogin FROM pg_roles WHERE rolname='flexkas_app';"
& "$bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -d postgres -c "SELECT datname FROM pg_database WHERE datname='FlexKas';"
```

## 3. Checklist manual yang masih diperlukan owner

- [ ] Konfirmasi database `FlexKas` dan role `flexkas_app` sudah dibuat (ikuti `09-LOCAL-POSTGRESQL-18-SETUP.md`).
- [ ] Konfirmasi `flexkas_app` → `rolsuper=false`, `rolcreatedb=false`, `rolcanlogin=true`.
- [ ] Buat `.env.local` berisi `DATABASE_URL=postgresql://flexkas_app:<URL-encoded-pass>@127.0.0.1:5432/FlexKas` dan secret auth/VAPID (jangan commit).
- [ ] Konfirmasi tidak ada database project lain yang dipakai FlexKas.

## 4. Catatan
- `.env.local`, `.local-data/`, `*.log`, dump, backup di-ignore Git (`.gitignore`).
- PostgreSQL lokal hanya listen 127.0.0.1 — jangan buka ke jaringan publik.
- Tidak menjalankan `DROP`/`TRUNCATE`/reset terhadap database apa pun.
