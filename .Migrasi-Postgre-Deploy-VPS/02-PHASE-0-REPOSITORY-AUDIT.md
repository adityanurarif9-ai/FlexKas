# 02 — Phase 0: Repository & Infrastructure Audit

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


## Tujuan

Memahami repository aktual dan seluruh dependensi Supabase sebelum mengubah arsitektur. Fase ini bersifat dominan read-only. Jangan mulai mengganti kode ketika inventaris belum lengkap.

## A. Repository dan runtime

- Verifikasi branch, commit, dan clean/dirty working tree.
- Baca `README.md`, `package.json`, `package-lock.json`, `.env.example`, `.gitignore`, `vite.config.js`, dan `vercel.json`.
- Inventarisasi versi Node, package, scripts, build output, PWA service worker, dan entry points.
- Temukan setiap environment variable melalui `import.meta.env` dan `process.env`.
- Cari semua pemakaian `@supabase/supabase-js`, `createClient`, `.auth`, `.from`, `.rpc`, bearer token, `SUPABASE_*`, dan pemanggilan `/api/*`.

## B. Source code dan API mapping

Audit minimal:

- `src/cloud.js`: login Supabase, snapshot RPC, save RPC, password change, API token.
- `src/main.js`: lifecycle aplikasi, save flow, snapshot loading, notifications, profile.
- `src/auth-ui.js`, `src/recovery*.js`, `src/account-policy.js`.
- `src/push-client.js`, `src/notification-*.js`, `src/reminder-alarm.js`, `src/transaction-notices.js`.
- Semua `api/*.js` dan `server/*.js`.
- `scripts/setup-accounts.mjs`, reset/recovery scripts, VAPID setup scripts.
- `public/sw-push.js`, build scripts, `reset-password.html`.

Buat tabel endpoint dan caller untuk login, session/me, snapshot, save, change password, push subscribe/unsubscribe, notification inbox, reminder, push test, dan transaction notices.

## C. SQL/schema inventory

Baca semua `supabase/*.sql` dan `supabase/migrations/*.sql`, bukan hanya README.

Inventarisasikan:

- Tabel, kolom, types, PK, FK.
- Unique/check constraints, indexes, defaults.
- Views, functions, triggers, policies, grants, roles, extensions.
- FK ke `auth.users`.
- Penggunaan `auth.uid()`, RLS, `SECURITY DEFINER`, `SECURITY INVOKER`, dan `search_path`.
- Struktur JSONB `flex_wallet.state`.
- Event/delivery tables dan claim/idempotency rules.

Buat dependency map agar seluruh object Supabase-specific memiliki pengganti yang jelas.

## D. Business rules dan feature inventory

Dokumentasikan dan buat test scenario untuk:

- Lima akun dan hak akses.
- Wallet snapshot/save dan revision conflict.
- Transaksi income/expense, validasi saldo, CRUD.
- Weekly dues, cicilan, bayar di muka, lebih bayar, pergantian tahun.
- Excel import preview, validation, backup/restore.
- Monthly/annual reports, CSV, print.
- Transaction events, inbox, reminder schedule.
- VAPID subscribe/test, cleanup endpoint 404/410, duplicate delivery claims.
- PWA install, service worker, offline shell.
- Password change/recovery.

## E. Infrastruktur

Minta owner menunjukkan hasil pemeriksaan tanpa mengirim password/token:

- Service PostgreSQL 18 di Windows, port, pgAdmin connection.
- Status Coolify/server.
- VPS CPU/RAM/disk free, Docker, firewall, domain/DNS, TLS.
- Jenis proxy, private network, volume, mekanisme backup.
- Apakah PostgreSQL sudah tersedia di VPS.

Jangan menjalankan remote command, login server, atau mengubah firewall tanpa akses dan izin eksplisit.

## Deliverables

Buat `AUDIT-REPORT.md` berisi:

1. Commit/branch yang diperiksa.
2. Diagram arsitektur saat ini.
3. Referensi Supabase per file/area kode.
4. API contract inventory dan frontend callers.
5. SQL schema/object inventory.
6. Data inventory dan FK ke `auth.users`.
7. Environment matrix tanpa nilai secret.
8. Baseline test/build results.
9. Security risk register dan migration risk.
10. Rekomendasi execution order.

## Acceptance criteria

- [ ] Semua penggunaan Supabase ditemukan.
- [ ] Semua SQL dan migration telah dibaca.
- [ ] Semua endpoint Vercel terpetakan ke caller.
- [ ] Fitur dan business rules utama terdokumentasi.
- [ ] Environment variable terinventarisasi tanpa membocorkan nilai.
- [ ] `npm test` dan `npm run build` dijalankan atau kegagalan dijelaskan.
- [ ] Tidak ada perubahan production database/data pengguna.
- [ ] Owner menyetujui audit dan target design sebelum Phase 1.

**Status:** `PASS` hanya setelah checklist selesai atau blocker diterima owner secara eksplisit.
