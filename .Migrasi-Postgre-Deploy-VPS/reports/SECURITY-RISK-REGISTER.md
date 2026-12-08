# SECURITY RISK REGISTER

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Diurutkan berdasarkan dampak terhadap **integritas data keuangan** dan keamanan autentikasi.

| ID | Risiko | Lokasi | Dampak | Mitigasi wajib (target) |
|---|---|---|---|---|
| R-01 | Frontend menulis tabel `flex_push_subscriptions` langsung; `user_id` dikirim dari client, keamanan bergantung RLS | `src/push-client.js:70-101` | Sedang — salah binding perangkat bila RLS salah | Backend menetapkan `user_id` dari session; hapus akses tabel dari browser |
| R-02 | Auth bergantung `auth.users`/`auth.uid()`/RLS/service_role Supabase yang tidak ada di PG mandiri | `supabase/001`, `server/push.js` | Tinggi — kehilangan kontrol akses bila ditiru naif | Ganti dengan session backend terverifikasi + autorisasi server; jangan terima identitas dari body |
| R-03 | Password hash Supabase Auth tidak kompatibel Argon2id | `scripts/*` | Tinggi — akun bisa tak bisa login / downgrade | `password_reset_required=true` + reset terkontrol; jangan anggap kompatibel |
| R-04 | Refresh/access token Supabase tidak dapat dipindah ke sistem baru | `src/cloud.js:74-84` | Sedang | Session baru dibuat saat login pertama; token lama tidak dimigrasi |
| R-05 | Service-role key Supabase sebagai satu-satunya kredensial backend | `server/push.js:6-7` | Tinggi — bypass RLS bila bocor | `DATABASE_URL` backend-only; role aplikasi least-privilege; secret di Coolify |
| R-06 | `CRON_SECRET`/VAPID private key bisa bocor via bundling Vite | `.env.example`, `scripts/check-env.mjs` | Tinggi | Gate build: `VITE_*` tidak boleh memuat secret; perlahan cek konsisten |
| R-07 | Token/session berpotensi di localStorage | tidak ditemukan saat ini (pakai cookie SDK) | — | Cookie HttpOnly+Secure+SameSite=Lax; jangan simpan di localStorage |
| R-08 | CSRF pada mutasi berbasis cookie | target Phase 2 | Sedang | Origin/Host check + CSRF token; `SameSite=Lax` |
| R-09 | Brute force login | tidak ada rate limit saat ini | Sedang | Rate limit login/refresh/reset per identifier+IP, tanpa lockout permanen (DoS) |
| R-10 | Enumerasi akun melalui recovery | `src/recovery-page.js:70-74` sudah generik | Rendah | Pertahankan respons generik pada `/api/auth/recovery/request` |
| R-11 | SQL injection | target: semua query wajib parameterized | Tinggi bila lalai | Dilarang interpolasi input user ke SQL |
| R-12 | SSRF via push endpoint | `server/push.js:48-66` sudah ada allowlist | Sedang | Pertahankan allowlist + validasi ulang di backend baru |
| R-13 | Kebocoran stack trace/SQL ke client | `respondError` | Sedang | Error handler terpusat; jangan bocorkan detail DB |
| R-14 | Port DB terekspos | target dev lokal OK; VPS nanti | Tinggi di VPS | Jangan publish 5432; private network |
| R-15 | Log memuat data sensitif | target: structured logging + redact | Sedang | Redact authorization/cookie/credential/push key |
| R-16 | `dev.err.log`/`dev.out.log` ada di tree | root repo | Rendah | Sudah di-ignore `*.log`; jangan di-commit |

## Catatan kepatuhan aturan
- Tidak ada secret ter-commit saat audit (`.env*` di-ignore kecuali `.env.example`; placeholder kosong).
- Tidak ada perubahan pada database Supabase production selama audit.
- `scripts/link-recovery-emails.mjs:22` mem-pin hostname proyek Supabase (bukan secret) — tetap dipindah ke konfigurasi bila script dimigrasi.

## Item rotasi yang direkomendasikan (bila nanti terindikasi terbuka)
- Bila pernah ada `SUPABASE_SERVICE_ROLE_KEY`/VAPID private key yang ter-commit atau terkirim ke chat: rotasi dan hentikan pemakaian nilai lama.
