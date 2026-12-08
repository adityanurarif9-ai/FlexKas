# 06 — Phase 4: PostgreSQL 18 Production di VPS dan Coolify

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


## Tujuan

Mempersiapkan infrastruktur production pada VPS Ubuntu 24.04 melalui Coolify tanpa mengarahkan aplikasi live sebelum deployment diverifikasi.

## Kondisi VPS yang diketahui

Dari screenshot owner:

- Ubuntu 24.04 LTS.
- 2 vCPU.
- 4 GB RAM.
- 40 GB NVMe.
- Coolify v4.7.10 terlihat pada saat screenshot.

Agent wajib meminta/menunggu pemeriksaan aktual sebelum mengubah konfigurasi VPS. Versi Coolify, disk free, Docker, firewall, domain, dan health server dapat berubah. Jangan menyalin IP publik/URL dashboard internal dari screenshot ke dokumentasi umum.

## Topologi service

Satu Coolify project dapat berisi:

1. `flexkas-web` — Vite static build.
2. `flexkas-api` — Node.js API service.
3. `flexkas-postgres` — PostgreSQL 18 dengan persistent volume.
4. Backup job/sidecar bila strategi Coolify mengharuskannya.

Semua service harus berada pada private network Coolify. Hanya reverse proxy web yang menerima traffic publik.

## PostgreSQL hardening

- Gunakan image PostgreSQL major 18 dengan patch tag terkontrol; hindari `latest` tanpa pinning.
- Persistent volume dedicated; jangan menyimpan database di ephemeral container filesystem.
- Jangan publish port `5432` ke host publik.
- Batasi `listen_addresses` dan `pg_hba.conf` sesuai private network.
- Pisahkan owner/migration, runtime, dan backup role.
- Backend tidak boleh memakai `postgres` superuser.
- Batasi RAM/connection sesuai VPS 4 GB RAM / 2 vCPU; jangan salin tuning server besar.
- Aktifkan healthcheck dan pantau WAL, disk growth, connections, locks.
- Gunakan TLS internal bila traffic DB melewati network yang tidak sepenuhnya trusted; minimal private network dan auth kuat.

## Secret management

Coolify environment/secrets minimal (nama final harus mengikuti implementasi):

- `NODE_ENV=production`
- `PORT`
- `DATABASE_URL` menggunakan private hostname database, bukan public IP
- `JWT_ACCESS_SECRET` atau private signing key sesuai desain
- refresh/session secret bila dibutuhkan
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`
- `CRON_SECRET`/scheduler credential
- `APP_ORIGIN`/trusted origin

Frontend `VITE_*` hanya berisi nilai yang boleh dipublikasikan. Jangan memasukkan `DATABASE_URL`, JWT signing secret, atau VAPID private key pada env yang dibundle oleh Vite.

## Domain dan reverse proxy

- Gunakan HTTPS valid pada domain aplikasi.
- Utamakan same-origin `/api` yang diproxy ke backend untuk menyederhanakan cookie/session.
- Jangan expose backend port langsung bila proxy internal tersedia.
- Jika cross-origin, CORS allowlist harus eksplisit.
- Terapkan security headers yang diuji: HSTS setelah HTTPS stabil, nosniff, frame policy sesuai UI, Referrer-Policy, CSP, no-store untuk auth responses.
- Pastikan service worker tidak men-cache API/auth responses.

## Capacity planning

VPS 2 vCPU/4 GB/40 GB merupakan titik awal untuk aplikasi internal kecil, bukan jaminan kapasitas. Agent harus mengukur dan membatasi:

- PostgreSQL memory dan max connections.
- Node.js memory dan connection pool.
- Coolify/proxy/OS overhead.
- Disk untuk image, logs, database, WAL, dan backup lokal.
- Resource headroom.

Jangan menetapkan tuning spekulatif tanpa pengukuran.

## Backup dan restore

Sebelum production data dimasukkan:

- Tentukan frekuensi dan retention bersama owner.
- Logical backup dapat memakai `pg_dump -Fc`; pertimbangkan WAL/PITR bila RPO/RTO membutuhkannya.
- Simpan backup di luar container dan idealnya di luar VPS.
- Enkripsi backup saat disimpan/dikirim.
- Uji restore ke DB terpisah.
- File backup harus punya timestamp, environment, database version, checksum.
- Password/encryption key backup disimpan terpisah.
- Jangan masukkan backup ke Git.

## Staging deployment

Sebelum production:

- Deploy ke staging domain/private URL.
- Gunakan staging database terpisah.
- Jalankan migrations dengan migration role.
- Jalankan smoke tests.
- Uji restart container dan persistensi volume.
- Uji DB outage/recovery dalam staging.
- Pastikan cron staging tidak mengirim notifikasi real (mock/no-op atau test recipient).

## Acceptance criteria

- [ ] Status VPS/Coolify aktual sehat dan resource headroom tercatat.
- [ ] PostgreSQL 18 berjalan dengan persistent volume.
- [ ] Port 5432 tidak terbuka untuk publik.
- [ ] DB hanya dapat dijangkau backend/private network dan admin channel yang disetujui.
- [ ] Runtime role bukan superuser.
- [ ] Secrets tersimpan di Coolify, tidak di Git/frontend bundle.
- [ ] HTTPS dan proxy routing tervalidasi.
- [ ] Backup di luar container tersedia dan restore berhasil.
- [ ] Staging app dapat restart tanpa kehilangan data.
- [ ] Health/readiness, logs, disk, memory, dan DB connections dapat dipantau.
