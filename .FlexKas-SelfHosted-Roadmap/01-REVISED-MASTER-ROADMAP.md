# 01 — FlexKas Revised Master Roadmap

## Tujuan

Membangun FlexKas sebagai aplikasi mandiri dengan frontend Vite, backend Node.js/Express, PostgreSQL 18, Docker, Coolify, dan domain `flexkas.flexbox.web.id`.

**Tidak melakukan migrasi data Supabase.** Database baru dimulai tanpa transaksi lama. Business rules lama dipahami dari source code/schema lalu diimplementasikan dan diuji kembali.

## Arsitektur target

```text
Browser / PWA
      |
      | HTTPS https://flexkas.flexbox.web.id
      v
Coolify Reverse Proxy / TLS
      |
      v
Nginx Frontend (Vite dist)
      |   /api/* reverse proxy
      +-------------------------> Node.js / Express API
                                      |
                                      | private DB connection
                                      v
                                  PostgreSQL 18
```

Target semua endpoint memakai same-origin:

```text
https://flexkas.flexbox.web.id/
https://flexkas.flexbox.web.id/api/auth/login
https://flexkas.flexbox.web.id/api/auth/me
https://flexkas.flexbox.web.id/api/wallet
https://flexkas.flexbox.web.id/api/notifications
```

Frontend tidak pernah membuka koneksi PostgreSQL. Database port `5432` tidak dipublikasikan ke internet.

## Status fase

| Phase | Nama | Status awal |
|---|---|---|
| 0 | Repository & Architecture Audit | `PASS` berdasarkan laporan sebelumnya; verifikasi ulang bila ada perubahan |
| 1 | PostgreSQL 18 Foundation | `PASS` berdasarkan laporan PostgreSQL 18.6; pertahankan database lokal |
| 2 | Standalone Backend & Authentication | `PASS` sebagai fondasi backend; frontend cutover belum selesai |
| 3 | PostgreSQL Integration & Feature Parity | `IN PROGRESS / NOT VERIFIED` |
| 4 | VPS Infrastructure & Coolify Setup | `NOT STARTED` |
| 5 | Deployment, Domain & Production Release | `NOT STARTED` |

## Phase 0 — Repository & Architecture Audit

Status yang dilaporkan: `PASS`.

Hasil yang harus tetap menjadi acuan:
- Memahami Vite + JavaScript frontend.
- Memahami backend Node.js/Express.
- Memahami PostgreSQL schema/migrations.
- Memahami lima anggota dan fixed admin/viewer policy.
- Memahami wallet JSONB, revision/CAS, iuran, laporan, Excel import, PWA, notifications, push, dan recovery.

Jika menemukan gap baru, tambahkan laporan; jangan mengulang audit dari nol tanpa alasan.

## Phase 1 — PostgreSQL 18 Foundation

Status yang dilaporkan: `PASS`.

Target:
- PostgreSQL lokal 18.6.
- Schema versioned migrations.
- Migration runner.
- `pg` connection pool.
- Wallet repository and transaction helper.
- Live PostgreSQL integration tests.

Database lokal yang sudah ada jangan di-reset. Gunakan database test terpisah untuk test destruktif.

## Phase 2 — Standalone Backend & Authentication

Status yang dilaporkan: `PASS` untuk fondasi.

Backend yang sudah dibangun meliputi Express, login Argon2id, HttpOnly session cookie, refresh session, auth routes, wallet API, notifications, push, dan recovery backend.

**Catatan:** Phase 2 tidak berarti frontend sudah menggunakan backend baru. Integrasi frontend secara menyeluruh menjadi tujuan Phase 3.

## Phase 3 — PostgreSQL Integration & Feature Parity

Status: `IN PROGRESS / NOT VERIFIED`.

Tujuan:
- Menghapus Supabase dari runtime frontend/backend FlexKas.
- Menghubungkan frontend Vite ke API standalone menggunakan same-origin cookie session.
- Menggunakan PostgreSQL baru dengan roster lima anggota.
- Memastikan seluruh fitur bisnis tetap berjalan.
- Membuat fresh database seed tanpa import data lama.
- Membuktikan kompatibilitas melalui PostgreSQL 18 integration tests dan browser tests.

Tidak ada export/import data Supabase.

Acceptance summary:
- Login, session, refresh, logout, change password, recovery.
- Admin/viewer authorization.
- Wallet read/write, revision conflict, transaction notifications.
- Income/expense CRUD dan balance validation.
- Weekly dues, installment, advance payment, overpayment, year rollover.
- Monthly/yearly reports, CSV/print.
- Excel import/preview/validation/backup/restore.
- In-app notification inbox, push subscribe/unsubscribe, reminders, test push.
- PWA install, service worker, update/offline shell.
- No Supabase runtime import/config required.

## Phase 4 — VPS Infrastructure & Coolify Setup

Status: `NOT STARTED`.

Codex VPS bertugas:
- Audit server `localhost` di Coolify (screenshot terdahulu menunjukkan `Attention required`; cari penyebab aktual).
- Verifikasi Docker, disk, memory, CPU, firewall, reverse proxy, dan server health.
- Membuat Project `FlexKas` dan environment `staging` terlebih dahulu.
- Menghubungkan GitHub repository/branch `main`.
- Menyiapkan Docker Compose resource dari repository.
- Menyediakan service web, API, dan PostgreSQL 18.
- Membuat persistent volume, private DB connectivity, runtime role least-privilege, health checks, resource constraints, logs, dan backup approach.
- Menjalankan database/API readiness check tanpa menerima pengguna production.

Jangan melakukan production cutover pada Phase 4.

## Phase 5 — Deployment, Domain & Production Release

Status: `NOT STARTED`.

Tujuan:
- Deploy candidate release dari commit yang telah disetujui.
- Validasi `flexkas.flexbox.web.id` DNS dan HTTPS.
- Deploy frontend, API, dan PostgreSQL pada Coolify.
- Seed akun lima anggota melalui bootstrap aman.
- Verifikasi session cookie, secure context, PWA, notifications, backup/restore.
- Tetapkan opening balance hanya setelah angka diberikan dan disetujui owner.
- Aktifkan production traffic setelah owner sign-off.

## Data policy

- Data lama Supabase tetap berada di Supabase; tidak otomatis masuk database baru.
- PostgreSQL baru mulai dengan state kosong/seed awal yang telah disetujui.
- Saldo awal tidak boleh ditebak atau disalin tanpa keputusan owner.
- Jika owner ingin membawa saldo awal, catat sebagai opening balance baru setelah verifikasi manual, bukan import transaksi historis.
- Simpan akses Supabase lama selama periode transisi yang ditentukan owner.

## Target VPS

Berdasarkan screenshot sebelumnya:
- Ubuntu 24.04 LTS.
- 2 vCPU.
- RAM 4 GB.
- 40 GB NVMe.
- Coolify v4.7.10 terlihat pada saat screenshot; versi aktual wajib dicek sebelum operasi.

Resource recommendation harus diukur ulang pada server. Jangan menerapkan tuning generik yang menghabiskan memory OS/Coolify.

## Deployment model

Gunakan Docker Compose berbasis Git repository di Coolify bila Compose berada di root repository. Coolify membedakan Git-based Docker Compose Application dan Docker Compose Empty Service; pilih tipe Git-based agar repository/branch menjadi source of truth.

Satu stack dapat mencakup:
- `web`: Nginx static frontend + reverse proxy `/api` ke API.
- `api`: Node.js/Express.
- `postgres`: PostgreSQL 18 dengan volume persisten.

Jangan mengekspos API atau PostgreSQL melalui public host port bila tidak diperlukan.

## Definition of done

FlexKas baru dinyatakan production-ready jika Phase 3, Phase 4, dan Phase 5 memiliki bukti PASS masing-masing. Project Coolify yang berhasil dibuat bukan bukti aplikasi siap production.
