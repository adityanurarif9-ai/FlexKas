# 01 — Master Plan Migrasi FlexKas ke PostgreSQL dan VPS

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


## Status terkini

Phase 3: `BLOCKED`. Tooling migrasi dan synthetic regression lulus; source Supabase belum dapat diakses, sehingga real export/import/reconciliation/restore belum boleh diklaim selesai. Lihat `reports/PHASE-3-EXIT-REVIEW.md`.

## 1. Tujuan akhir

Mengubah FlexKas dari aplikasi yang terikat pada Supabase Auth, Supabase Postgres RPC, dan Supabase REST client menjadi aplikasi mandiri pada infrastruktur sendiri:

- Frontend Vite static app.
- Backend Node.js API sebagai service/container permanen.
- PostgreSQL 18 sebagai database utama.
- Authentication dan session management dikelola backend.
- Web Push menggunakan VAPID sendiri.
- Deployment/service lifecycle dikelola Coolify pada VPS Ubuntu 24.04.

Migrasi harus mempertahankan data, identitas anggota, hak akses, validasi keuangan, revision concurrency, notifikasi, laporan, PWA, dan recovery.

## 2. Baseline repository yang wajib diverifikasi ulang

Pada audit awal repository terlihat menggunakan:

- Vite + vanilla JavaScript; bukan React/Next.js.
- Node ESM (`"type": "module"`).
- `@supabase/supabase-js` untuk browser dan backend.
- `web-push` untuk Web Push.
- PGlite sebagai dependency development/test.
- SQL inti `supabase/001_team_accounts.sql`.
- SQL notifikasi `supabase/migrations/20261203125817_transaction_notifications.sql`.
- Fungsi Vercel di `api/`, business logic di `server/`.
- Build Vite menghasilkan `dist/`; `vercel.json` mengatur API/cron Vercel.
- `src/cloud.js` menjadi adapter Supabase untuk auth, snapshot/save, password, dan API token.

Agent wajib memeriksa commit terkini. Baseline ini bukan pengganti audit.

## 3. Perilaku bisnis yang tidak boleh berubah

### Anggota dan akses

| member_key | Nama | Jabatan | Akses |
|---|---|---|---|
| `adit` | Adit | Leader | viewer |
| `rainer` | Rainer | Wakil Leader | viewer |
| `kiandra` | Kiandra | Keamanan | viewer |
| `bima` | Bima | Kreatif | viewer |
| `fakhri` | Fakhri | Bendahara | admin |

Fakhri adalah satu-satunya admin. Tidak ada self-registration. Role ditentukan dari record anggota tepercaya, bukan input browser, email kiriman client, atau `user_metadata`.

### Kas dan transaksi

- Baseline menyimpan state kas sebagai satu JSONB pada `flex_wallet.state`, dengan `revision`.
- `flex_snapshot()` menyediakan snapshot dan profil.
- `flex_save_wallet()` melakukan validasi, admin check, row lock, expected-revision check, dan kenaikan revision.
- Constraint SQL menjaga struktur state, anggota, transaksi, periode iuran, nominal, dan saldo.
- Transaksi baru membuat event notifikasi melalui trigger pada migrasi notifikasi.
- Pertahankan format state pada migrasi pertama. Perubahan bentuk data harus versioned dan punya backward compatibility.

### Iuran, waktu, laporan

- Pertahankan iuran mingguan/tahun-minggu, cicilan, bayar di muka, lebih bayar, alokasi per minggu, dan tanggal pembayaran sebenarnya.
- Aturan tanggal bisnis memakai `Asia/Jakarta`.
- Pertahankan laporan bulanan/tahunan, saldo awal/akhir, CSV, dan validasi impor Excel.
- Impor Excel mengganti kas bersama; wajib ada preview, backup, validasi, dan atomic commit.

### Notifikasi dan PWA

- Inbox tetap tersedia meski perangkat tidak mengaktifkan push.
- Pertahankan reminder, test push, transaction notice, idempotency, dan cleanup subscription expired.
- Pertahankan service worker, manifest, ikon, instalasi PWA, dan offline shell.
- Jangan menjanjikan alarm saat aplikasi tertutup; kemampuan background mengikuti browser/OS.

## 4. Target architecture

```text
Browser / Installed PWA
        | HTTPS
        v
Coolify reverse proxy / TLS
        |                         |
        v                         v
flexkas-web                  flexkas-api
Vite static build            Node.js HTTP service
                                  |
                                  | private Docker network
                                  v
                             PostgreSQL 18
                                  |
                                  +-- persistent volume
                                  +-- scheduled backup

flexkas-api:
- outbound HTTPS untuk provider Web Push
- internal protected scheduler endpoint
- structured logs
```

Rekomendasi routing: domain frontend menjadi origin utama dan `/api/*` diproxy ke backend. Ini menyederhanakan cookie/CORS. Jika memakai subdomain terpisah, agent wajib merancang CORS allowlist, SameSite, dan CSRF secara eksplisit.

## 5. Fase pengerjaan

### Phase 0 — Repository & infrastructure audit

Output: audit report, dependency inventory, API contract inventory, schema inventory, baseline tests, security risk register, environment checklist. Tidak ada refactor besar.

### Phase 1 — Local PostgreSQL 18 foundation

Output: schema PostgreSQL murni, migrations versioned, seed lima anggota tanpa secret, indexes/constraints, DB connection module, migration runner, integration test.

### Phase 2 — Backend API & Supabase decoupling

Output: Node API service, auth mandiri, session/refresh lifecycle, authorization, wallet/member API, notification API, push endpoints, cron endpoint, validation, error handling, rate limit, security tests. Frontend beralih ke API client.

### Phase 3 — Data migration & feature parity

Output: export/import runbook, account mapping/reset plan, data verification/reconciliation, feature parity tests. Supabase tetap sumber data sampai cutover.

### Phase 4 — VPS PostgreSQL & Coolify infrastructure

Output: PostgreSQL service/container, private network, persistent volume, DB roles/secrets, backup/restore test, health checks, resource limits, firewall review.

### Phase 5 — Deployment, cutover, rollback

Output: web/API deployments, smoke tests, final backup, write freeze, final import, cutover plan, rollback decision, monitoring, sign-off.

## 5b. Status pelaksanaan

| Fase | Status | Bukti |
|---|---|---|
| Phase 0 | `PASS` | `reports/PHASE-0-AUDIT-REPORT.md` + 6 laporan pendukung |
| Phase 1 | `PASS` | `database/migrations/0001_initial_schema.sql`, `server/db/`, `reports/PHASE-1-LOCAL-DATABASE-REPORT.md` |
| Phase 2 | `PASS` | `server/routes/`, `server/services/`, `reports/PHASE-2-BACKEND-API-REPORT.md` |
| Phase 3 | `NOT STARTED` | — |
| Phase 4 | `NOT STARTED` | di luar scope sesi ini |
| Phase 5 | `NOT STARTED` | di luar scope sesi ini |

## 6. Dependency order

```text
Phase 0 -> Phase 1 -> Phase 2 -> Phase 3 -> Phase 4 -> Phase 5
```

Dokumentasi operasional/backup dapat disiapkan paralel, tetapi production cutover tidak boleh mendahului Phase 3 dan 4.

## 7. Keputusan desain awal

1. Database PostgreSQL 18.
2. Driver Node: `pg` (node-postgres), pool dibatasi sesuai resource VPS.
3. Backend Node.js HTTP API; Express dapat digunakan bila sesuai kebutuhan.
4. Request validation memakai satu library yang konsisten (misalnya Zod).
5. Password disimpan sebagai Argon2id hash.
6. Access token berumur pendek; refresh token opaque, rotating, disimpan hash dan dapat dicabut.
7. Cookie `HttpOnly`, `Secure` pada HTTPS, `SameSite=Lax` bila same-origin; mutasi dilindungi CSRF/Origin checks.
8. No public signup; akun dibuat/di-reset dengan prosedur owner.
9. Hanya backend yang mendapat kredensial DB. Browser tidak pernah langsung ke PostgreSQL.
10. Pertahankan wallet JSONB dahulu; normalisasi adalah pekerjaan lanjutan.
11. PostgreSQL dan app berada dalam private Docker network; jangan publish 5432.
12. Timestamp teknis UTC; timezone bisnis `Asia/Jakarta` eksplisit.

## 8. Asumsi yang dilarang

- Password hash Supabase Auth otomatis kompatibel dengan Argon2id.
- `auth.users`, `auth.uid()`, RLS, `SECURITY DEFINER`, dan trigger Supabase dapat dipindah tanpa desain pengganti.
- Endpoint `api/*.js` otomatis aktif ketika hanya deploy Vite static build.
- `npm run dev` Vite menjalankan fungsi Vercel; README menunjukkan `/api/*` dapat 404 pada local Vite.
- PGlite identik dengan PostgreSQL 18.
- Dump konsisten dengan transaksi terbaru jika source masih menerima write selama ekspor.

## 9. Release gates

Cutover hanya jika seluruh poin berikut dipenuhi:

- Data penting dipetakan dan reconciliation cocok.
- Lima akun terpetakan; hanya Fakhri admin.
- Password/session migration plan disetujui.
- Viewer mutation ditolak pada backend.
- Semua test existing/new lulus atau exception disetujui.
- Build frontend/backend sukses.
- PostgreSQL 18 integration tests lulus.
- Backup dan restore teruji.
- HTTPS, proxy, health check, scheduler, push, dan logs tervalidasi.
- Rollback plan direview dan owner menyetujui.
