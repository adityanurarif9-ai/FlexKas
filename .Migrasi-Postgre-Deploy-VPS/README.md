# FlexKas — Migrasi PostgreSQL & Deployment VPS

Folder ini berisi **dokumen instruksi untuk AI coding agents** yang mengerjakan migrasi FlexKas dari Supabase menuju PostgreSQL mandiri, pengembangan lokal pada PostgreSQL 18 Windows, dan deployment production melalui Coolify pada VPS Ubuntu 24.04.

> **Aturan utama:** kerjakan fase secara berurutan. Jangan melakukan cutover production sebelum fase sebelumnya lulus. Jangan menghapus, mengubah, atau menimpa database Supabase production selama migrasi dan validasi.

## Dokumen dan urutan pengerjaan

| Urutan | Dokumen | Tujuan |
|---|---|---|
| 1 | [00-AGENT-OPERATING-RULES.md](./00-AGENT-OPERATING-RULES.md) | Kontrak kerja dan batasan semua agent |
| 2 | [01-MASTER-PLAN.md](./01-MASTER-PLAN.md) | Arsitektur target, fase, dependensi, dan strategi keseluruhan |
| 3 | [02-PHASE-0-REPOSITORY-AUDIT.md](./02-PHASE-0-REPOSITORY-AUDIT.md) | Audit sebelum perubahan kode |
| 4 | [03-PHASE-1-LOCAL-POSTGRESQL-18.md](./03-PHASE-1-LOCAL-POSTGRESQL-18.md) | PostgreSQL 18 lokal dan migration schema |
| 5 | [04-PHASE-2-BACKEND-AUTH-DECOUPLING.md](./04-PHASE-2-BACKEND-AUTH-DECOUPLING.md) | Backend API, autentikasi mandiri, pelepasan Supabase SDK |
| 6 | [05-PHASE-3-DATA-MIGRATION-FEATURE-PARITY.md](./05-PHASE-3-DATA-MIGRATION-FEATURE-PARITY.md) | Migrasi data dan kesetaraan fitur |
| 7 | [06-PHASE-4-VPS-POSTGRESQL-COOLIFY.md](./06-PHASE-4-VPS-POSTGRESQL-COOLIFY.md) | PostgreSQL production di Coolify |
| 8 | [07-PHASE-5-DEPLOY-CUTOVER-ROLLBACK.md](./07-PHASE-5-DEPLOY-CUTOVER-ROLLBACK.md) | Deployment, cutover, verifikasi, rollback |
| 9 | [08-SECURITY-BACKUP-OPERATIONS.md](./08-SECURITY-BACKUP-OPERATIONS.md) | Keamanan, backup, monitoring, operasional |
| 10 | [09-LOCAL-POSTGRESQL-18-SETUP.md](./09-LOCAL-POSTGRESQL-18-SETUP.md) | Membuat database `FlexKas` pada Windows |
| 11 | [10-MIGRATION-MATRIX-ACCEPTANCE.md](./10-MIGRATION-MATRIX-ACCEPTANCE.md) | Matriks fitur, validasi, dan release gate |

## Cara menggunakan dengan AI coding agent

1. Buka repository `adityanurarif9-ai/FlexKas` pada agent.
2. Minta agent membaca `00-AGENT-OPERATING-RULES.md`, `01-MASTER-PLAN.md`, dan dokumen fase aktif secara penuh.
3. Mulai dari Phase 0. Agent harus mengembalikan temuan audit berdasarkan file aktual sebelum mengedit kode.
4. Setelah fase lulus dan hasilnya direview, baru izinkan fase berikutnya.
5. Jangan meminta agent mengerjakan seluruh fase sekaligus dalam satu perubahan besar.

## Kondisi awal dan keputusan

- Repository: `https://github.com/adityanurarif9-ai/FlexKas`
- Branch awal yang diaudit: `main` (agent wajib memeriksa ulang branch/commit sebelum bekerja).
- PostgreSQL lokal: PostgreSQL 18 pada Windows, dikelola melalui pgAdmin 4.
- Database development tujuan: `FlexKas` (quoted identifier/case-sensitive; lihat dokumen setup).
- Login role lokal: `flexkas_app`.
- VPS: Ubuntu 24.04 LTS, 2 vCPU, 4 GB RAM, 40 GB NVMe.
- Deployment: Coolify v4.7.10 terlihat pada screenshot; versi harus diverifikasi ulang.
- Stack target: Vite + JavaScript frontend, Node.js API, PostgreSQL, `pg`, Argon2id, session/refresh token aman, Web Push.
- Timezone aturan tanggal bisnis: `Asia/Jakarta`.
- Anggota tetap: Adit, Rainer, Kiandra, Bima, Fakhri.
- Hak akses: Fakhri satu-satunya admin; empat anggota lain viewer.

## Batasan penting

- Password database **tidak disimpan** di folder ini. Password diberikan terpisah dan hanya boleh masuk ke `.env.local`/secret manager, bukan Git.
- Database lokal belum tercipta hanya karena dokumen ini tersedia. Jalankan instruksi `09-LOCAL-POSTGRESQL-18-SETUP.md` melalui pgAdmin 4.
- Jangan menyalin seluruh schema internal Supabase ke PostgreSQL mandiri. Migrasikan schema aplikasi secara terkontrol.
- Jangan mengasumsikan password hash dari Supabase Auth dapat digunakan langsung oleh sistem Argon2id baru.
- Jangan membuka port PostgreSQL `5432` ke internet publik pada VPS.
- Jangan menghapus proyek Supabase lama setelah cutover; pertahankan untuk rollback sampai periode stabilisasi selesai.

## Status fase

Diperbarui otomatis oleh agent. Status: `NOT STARTED` | `IN PROGRESS` | `BLOCKED` | `PASS`.

| Fase | Status | Catatan |
|---|---|---|
| Phase 0 — Repository & Infrastructure Audit | `PASS` | Laporan di `reports/`. Menunggu persetujuan owner. |
| Phase 1 — Local PostgreSQL 18 Foundation | `PASS` | Schema, migration runner, pool, dan validasi live PostgreSQL 18 selesai. |
| Phase 2 — Backend API, Auth, Supabase Decoupling | `PASS` | Backend + auth + test live selesai; frontend switch ditunda ke cutover. |
| Phase 3 — Data Migration & Feature Parity | `BLOCKED` | Tooling, target audit, backup, and synthetic pipeline done; real source credentials and rehearsal DB pending owner. |
| Phase 4 — VPS PostgreSQL & Coolify | `NOT STARTED` | Di luar scope sesi ini. |
| Phase 5 — Deployment, Cutover, Rollback | `NOT STARTED` | Di luar scope sesi ini. |

Log eksekusi: `reports/EXECUTION-LOG.md`.
