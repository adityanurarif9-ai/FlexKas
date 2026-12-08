# FlexKas — Self-Hosted PostgreSQL & VPS Roadmap

Dokumentasi ini adalah pedoman kerja untuk mengubah FlexKas dari aplikasi yang terikat pada Supabase menjadi aplikasi mandiri dengan PostgreSQL 18, Node.js API, Docker, dan Coolify.

**Repository:** https://github.com/adityanurarif9-ai/FlexKas  
**Branch utama:** `main`  
**Domain tujuan:** `flexkas.flexbox.web.id`  
**Target VPS:** Ubuntu 24.04 LTS, 2 vCPU, RAM 4 GB, NVMe 40 GB, Coolify  
**Database target:** PostgreSQL 18  
**Timezone operasional:** `Asia/Jakarta`

> **Keputusan arsitektur utama:** Tidak dilakukan migrasi data Supabase ke PostgreSQL. Data kas lama, transaksi lama, dan histori lama tetap berada di Supabase sebagai arsip/referensi sampai owner memutuskan kebijakan retensi. Aplikasi PostgreSQL dimulai dengan database baru dan akun baru. Jangan menyalin data keuangan lama secara otomatis.

## Dokumen dalam paket

| File | Tujuan |
|---|---|
| `00-GLOBAL-AGENT-RULES.md` | Aturan yang wajib diikuti semua coding/deployment agents |
| `01-REVISED-MASTER-ROADMAP.md` | Roadmap resmi Phase 0–5 dan arsitektur target |
| `02-PROMPT-LOCAL-AGENT-PHASE-3.md` | Prompt untuk coding agent lokal menyelesaikan integrasi PostgreSQL dan feature parity |
| `03-PROMPT-CODEX-VPS-PHASE-4.md` | Prompt Codex VPS untuk membuat Project FlexKas dan menyiapkan infrastruktur Coolify |
| `04-PROMPT-CODEX-VPS-PHASE-5.md` | Prompt Codex untuk staging, domain, HTTPS, dan production release |
| `05-CODEX-VPS-OPERATIONS-RUNBOOK.md` | Langkah operasional dan command reference VPS/Coolify |
| `06-ENVIRONMENT-SECRETS-MATRIX.md` | Environment variables dan aturan secret management |
| `07-ACCEPTANCE-ROLLBACK-AND-HANDOVER.md` | Kriteria kelulusan, rollback, dan handover |

## Status awal yang menjadi asumsi

- Phase 0 — Repository & Architecture Audit: `PASS` berdasarkan laporan proyek.
- Phase 1 — PostgreSQL 18 Foundation: `PASS` berdasarkan laporan proyek.
- Phase 2 — Standalone Backend & Authentication: `PASS` untuk fondasi backend; integrasi frontend ke backend tetap menjadi pekerjaan Phase 3.
- Phase 3 — PostgreSQL Integration & Feature Parity: `PASS` for implementation based on `.FlexKas-SelfHosted-Roadmap/reports/PHASE-3-IMPLEMENTATION-REPORT.md`; email, HTTPS browser/device flows remain staging validation.
- Phase 4 — VPS Infrastructure & Coolify Setup: `IN PROGRESS`; read-only audit and Compose prep are complete. `localhost` is Server Ready; Attention is caused by a Traefik update notice. Project/environment creation and deployment await secure dashboard access and owner acknowledgement of shared VPS capacity.
- Phase 5 — Deployment, Domain & Production Release: `NOT STARTED`.

Agent wajib memverifikasi ulang bukti pada repository/lingkungan yang sedang dikerjakan. Status di atas bukan izin untuk melewati test.

## Cara menggunakan

1. Tempatkan folder ini di root repository FlexKas, misalnya `.FlexKas-SelfHosted-Roadmap/`.
2. Minta coding agent lokal membaca `00`, `01`, lalu jalankan prompt pada `02`.
3. Setelah Phase 3 lulus, jalankan Codex VPS dengan prompt `03`.
4. Setelah infrastruktur siap dan staging lolos, jalankan prompt `04`.
5. Jangan gabungkan prompt Phase 3, 4, dan 5 menjadi satu deployment tanpa gate.

## Peringatan

- Jangan mengirim password, private key, API key, VAPID private key, cookie, atau connection string ke chat atau dokumen.
- Jangan menjalankan command destruktif pada database/VPS tanpa backup, identifikasi target, dan approval eksplisit.
- Jangan hapus Supabase, proyek Vercel lama, DNS record yang tidak terkait, project Coolify lain, atau resource Docker yang sudah ada.
- Jangan membuat transaksi awal/nominal saldo sendiri. Nilai saldo awal harus diberikan dan disetujui owner.
