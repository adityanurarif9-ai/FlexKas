# 03 — Prompt Codex VPS: Phase 4 — VPS Infrastructure & Coolify Setup

Jalankan prompt ini di Codex App/agent yang memiliki workspace repository FlexKas dan akses VPS/Coolify yang sah. Prompt ini hanya untuk Phase 4, bukan production release.

---

# MASTER PROMPT — PHASE 4: FLEXKAS PROJECT PROVISIONING DI COOLIFY

Repository: `https://github.com/adityanurarif9-ai/FlexKas`  
Branch: `main`  
VPS: Ubuntu 24.04 LTS, 2 vCPU, 4 GB RAM, 40 GB NVMe  
Platform: Coolify (screenshot sebelumnya menunjukkan v4.7.10; periksa versi aktual)  
Project yang harus dibuat: `FlexKas`  
Environment awal: `staging`  
Domain target final: `flexkas.flexbox.web.id`

## Misi

Periksa VPS dan Coolify, lalu buat Project `FlexKas` di Coolify. Siapkan resource frontend, API, dan PostgreSQL 18 menggunakan konfigurasi yang benar dari repository. Gunakan environment `staging` terlebih dahulu.

**Jangan melakukan production cutover. Jangan arahkan domain production. Jangan menghapus project/service yang sudah ada.**

## A. Prasyarat wajib

1. Phase 3 harus berstatus `PASS` berdasarkan laporan dan test aktual. Jika belum PASS, jangan deploy aplikasi; lakukan hanya audit infrastruktur dan pembuatan project/environment jika aman.
2. Pastikan Codex benar-benar memiliki koneksi SSH dan/atau akses Coolify dashboard/API. Jika tidak, jangan berpura-pura mengoperasikan VPS.
3. Gunakan credential store/SSH key yang sudah diberikan. Jangan meminta private key/password dikirim di chat.
4. Pastikan owner mengizinkan operasi pada VPS ini.
5. Catat commit `main` yang akan dipakai.

## B. Initial read-only audit

Sebelum perubahan apa pun, identifikasi server target. Jalankan perintah read-only yang relevan:

```bash
whoami
hostnamectl
uname -a
uptime
free -h
df -h
lsblk
docker version
docker compose version
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
docker network ls
```

Jangan cetak environment variables atau secrets.

Periksa:
- OS/version.
- CPU/RAM/disk available.
- Docker daemon dan Compose plugin.
- Coolify version.
- Reverse proxy status.
- Listening ports.
- Firewall/security groups.
- Existing containers, volumes, networks.
- Existing Coolify projects/resources.
- Status server `localhost` yang sebelumnya menunjukkan `Attention required`.

Jangan mengasumsikan status lama masih berlaku. Cari penyebab aktual status attention. Jangan reinstall Docker/Coolify atau restart service global sebagai percobaan pertama.

Jika disk/memory/SSH/server health tidak layak, tandai `BLOCKED` dan jelaskan.

## C. Create Coolify Project

Di Coolify:

1. Buka Projects.
2. Buat Project bernama `FlexKas`.
3. Buat Environment `staging`.
4. Pastikan project FlexBox dan `My first project` tetap utuh.
5. Pilih server `localhost` hanya setelah status/server health diperiksa dan owner menerima bahwa workload berbagi resource dengan Coolify.
6. Jangan menambah server atau mengubah SSH settings tanpa kebutuhan.

Jangan membuat project duplikat jika `FlexKas` sudah ada. Periksa resources terlebih dahulu.

## D. Repository integration

Repository publik:

```text
https://github.com/adityanurarif9-ai/FlexKas
```

Gunakan branch `main` dan Docker Compose yang tersimpan di Git sebagai source of truth.

**Pilih Git-based Docker Compose Application** jika Coolify versi saat ini menyediakan opsi tersebut. Jangan memilih Docker Compose Empty hanya untuk stack yang seharusnya mengikuti repository dan branch.

Atur:
- Repository URL.
- Branch `main`.
- Base directory root repository.
- Docker Compose path sesuai lokasi Compose yang sudah direview.
- Build context sesuai Dockerfile.
- Tidak ada `.env.local`/`.local-data` yang masuk build context.

Coolify UI versi aktual bisa berbeda; gunakan label/opsi yang tersedia saat sesi.

## E. Review Compose sebelum deploy

Jangan langsung deploy Compose yang ada hanya karena file sudah ada di Git. Audit dan perbaiki bila perlu pada local repository terlebih dahulu, lalu push.

Target services:

### `web`
- Build static Vite `dist` ke Nginx image.
- Nginx serve SPA fallback dengan benar.
- `/api/*` reverse proxy ke `api` service internal.
- Jangan mount folder `dist` dari host bila folder tersebut tidak ada di deployment host.
- Port internal 80.
- Healthcheck lokal.

### `api`
- Node.js production runtime.
- Bind `0.0.0.0`.
- Port internal sesuai `PORT` (contoh 8787; ikuti source aktual).
- `DATABASE_URL` memakai service hostname internal PostgreSQL.
- Runtime DB user least-privilege, bukan `postgres`/owner.
- Health/readiness endpoint.
- Graceful shutdown.
- Network egress tersedia untuk Web Push/email provider jika dipakai.

### `postgres`
- PostgreSQL major version 18, patch/tag ditentukan secara eksplisit setelah cek image yang sesuai.
- Persistent volume dedicated.
- Volume mount mengikuti dokumentasi resmi image PostgreSQL 18 yang dipakai; jangan menyalin mount path dari image lama tanpa verifikasi.
- Tidak ada public `ports:` untuk 5432.
- Hanya API/migration/admin network yang disetujui dapat menjangkau database.
- Healthcheck `pg_isready`.
- Password melalui secret/environment Coolify, tidak ada default hardcoded.

### Network
- API perlu konektivitas ke PostgreSQL dan outbound HTTPS untuk provider email/Web Push.
- PostgreSQL harus private-only.
- Jangan memberi `internal: true` pada satu-satunya network API bila API perlu outbound internet.
- Rancang pemisahan network secara eksplisit: DB network internal untuk API+DB, serta network aplikasi/egress yang sesuai untuk API; web hanya menerima koneksi reverse proxy dan API internal.
- Jangan `ports:` publish untuk API/DB kecuali alasan teknis telah dibuktikan dan owner menyetujui.
- Verifikasi hostname service aktual dalam network Coolify.

## F. Database roles

Gunakan role terpisah:

- `flexkas_owner`: ownership/administration, tidak dipakai runtime.
- `flexkas_migrator`: menjalankan schema migrations.
- `flexkas_api`: runtime least privilege.
- backup role sesuai strategi pg_dump.

Jika migration dijalankan satu kali saat deployment, gunakan init/migration job terpisah atau prosedur yang memastikan runtime API tidak berjalan sebagai owner.

Jangan menggunakan `POSTGRES_USER` superuser sebagai `DATABASE_URL` runtime.

Database production/staging harus berisi schema baru dan roster awal saja. Jangan import data Supabase lama.

## G. Coolify environment variables

Isi environment variables melalui UI/secret store Coolify. Jangan tulis nilainya ke repo, terminal logs, screenshot publik, atau laporan.

Rujuk `06-ENVIRONMENT-SECRETS-MATRIX.md`.

Minimal:
- `NODE_ENV=production` untuk staging container production-like.
- `PORT`, `HOST=0.0.0.0`.
- `DATABASE_URL` ke service PostgreSQL internal dengan role `flexkas_api`.
- JWT/session secrets sesuai implementasi.
- `APP_ORIGIN`/allowed origins staging terlebih dahulu.
- VAPID public/private sesuai kebijakan secret.
- `RECOVERY_DELIVERY_URL` hanya bila email provider siap.
- scheduler secret bila scheduler aktif.

Jangan aktifkan scheduled reminder ke pengguna sungguhan dalam staging. Gunakan scheduler disabled/mock/test recipient.

## H. Resource limits and server safety

VPS 2 vCPU/4 GB/40 GB harus memiliki headroom untuk OS dan Coolify.

Ukur penggunaan aktual. Hindari menebak tuning Postgres.

Batas awal hanya rekomendasi untuk diuji, bukan angka wajib:
- PostgreSQL memory budget sekitar 1–1.5 GB.
- API memory budget sekitar 512 MB.
- Web static server kecil.
- Sisakan RAM untuk OS, Docker, Coolify, reverse proxy, cache, dan deployment build.
- Connection pool API harus kecil dan sesuai max_connections.

Jika build menghabiskan resource, pertimbangkan build di luar VPS/CI setelah owner menyetujui; jangan mengubah arsitektur tanpa dokumentasi.

## I. Staging deployment only

Phase 4 hanya boleh:
- Membuat project/environment.
- Menyiapkan repository resource.
- Menyiapkan volumes/networks/secrets.
- Menjalankan PostgreSQL staging dan migration awal.
- Menjalankan API/web staging tanpa domain production.
- Menguji internal health/readiness.

Jangan:
- Menambahkan domain production.
- Mengubah record DNS.
- Mengarahkan pengguna ke VPS.
- Mengaktifkan cron/push real.
- Menghapus aplikasi Vercel/Supabase.
- Menghapus project FlexBox atau service existing.

## J. Deployment validation

Verifikasi:
- Semua container expected running/healthy.
- PostgreSQL volume tetap ada setelah container restart.
- API `/api/health/live` dan `/api/health/ready` valid (gunakan endpoint aktual).
- Web dapat melayani static app.
- Nginx proxy `/api` ke API.
- API dapat mengakses PostgreSQL.
- API dapat melakukan outbound HTTPS bila dibutuhkan.
- DB tidak memiliki public port mapping.
- Runtime DB role bukan superuser.
- Tidak ada secret pada logs.
- Coolify resource dan deployment logs sehat.

Jangan jalankan destructive volume test. Uji persistensi dengan data healthcheck/test yang aman.

## K. Git and reports

Jika ada perubahan repository:
- Lakukan di workspace lokal.
- Review diff dan test.
- Commit dan push normal ke `main`.
- Baru deploy commit SHA yang tercatat.

Buat report:

```text
.FlexKas-SelfHosted-Roadmap/reports/PHASE-4-VPS-AUDIT.md
.FlexKas-SelfHosted-Roadmap/reports/PHASE-4-COOLIFY-SETUP.md
.FlexKas-SelfHosted-Roadmap/reports/PHASE-4-DEPLOYMENT-VALIDATION.md
.FlexKas-SelfHosted-Roadmap/reports/PHASE-4-OWNER-ACTIONS.md
```

Catat server identity, current Coolify version, resource usage, project ID/name, environment, resource names, commit SHA, deployment ID/status, volume/network design, DB role, health results, known issues. Jangan mencatat credential atau raw secrets.

## Phase 4 exit gate

Phase 4 `PASS` jika Project FlexKas benar-benar dibuat di Coolify, Compose resource terhubung ke Git, PostgreSQL 18 staging berjalan dengan volume, API/web staging berjalan, healthcheck lulus, DB private-only, runtime DB least privilege, dan tidak ada perubahan DNS/production yang tidak disetujui.

Jika akses Coolify/SSH tidak tersedia atau server `Attention required` belum terselesaikan, tandai `BLOCKED`; jangan mengarang project/resource ID.

**Jangan mengerjakan production release/Phase 5 dari prompt ini.**
