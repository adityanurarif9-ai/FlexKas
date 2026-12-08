# 08 — Security, Backup, dan Operational Runbook

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Berlaku selama development, staging, dan production.

## 1. Secrets inventory

| Secret/config | Lokasi | Frontend? |
|---|---|---|
| `DATABASE_URL` / DB password | Backend secret/Coolify | Tidak |
| JWT signing secret/private key | Backend secret | Tidak |
| Refresh/session key material bila ada | Backend | Tidak |
| VAPID public key | Frontend + backend | Ya, public key saja |
| VAPID private key | Backend | Tidak |
| `CRON_SECRET`/scheduler credential | Backend/scheduler | Tidak |
| `APP_ORIGIN` | Config | URL public boleh |

Tidak ada nilai secret di dokumen ini. `.env.example` hanya berisi placeholder.

## 2. Authentication controls

- Argon2id password hash.
- Password reset terverifikasi dan dapat diaudit.
- Login rate limit.
- Refresh token rotation dan reuse detection.
- Logout/revoke session.
- CSRF protection untuk cookie session.
- Origin/Host validation.
- Session expiry dan revoke saat password reset.
- No public signup.
- Admin authorization dari member mapping database.

## 3. API controls

- Parameterized SQL.
- Request schema validation.
- Body-size limit.
- Rate limit untuk login, password reset, push test, reminder, dan operasi sensitif.
- Idempotency key/unique DB claim untuk operasi notifikasi.
- CORS deny-by-default bila cross-origin tidak dibutuhkan.
- Security headers yang diuji terhadap PWA.
- Error response tidak memuat SQL, stack trace, secret, atau token.
- Structured logging dengan redact authorization header, cookie, credential, dan push endpoint/key.

## 4. PostgreSQL controls

- DB listen hanya localhost/private interface.
- Port 5432 tidak dipublish ke internet.
- Runtime role non-superuser dan least privilege.
- Migration role berbeda dari runtime.
- Tidak ada public DB user.
- Prepared/parameterized query.
- Connection pool sesuai kapasitas VPS kecil.
- Statement/idle transaction timeout dievaluasi.
- Migration dapat dilacak.

## 5. Backup strategy

Owner menentukan retention dan tujuan backup. Baseline yang perlu disetujui:

- Logical backup terjadwal memakai `pg_dump -Fc`.
- Backup berada di luar container dan idealnya di luar VPS.
- Minimal satu salinan offsite/encrypted.
- Retention harian/mingguan/bulanan ditetapkan berdasarkan kebutuhan dan kapasitas.
- Backup diberi timestamp, environment, database version, checksum.
- Password/encryption key backup disimpan terpisah.
- Tidak ada backup di Git.

## 6. Restore drill

Restore harus benar-benar dilakukan ke database terpisah:

1. Ambil satu file backup.
2. Buat database restore sementara.
3. Restore dengan `pg_restore`.
4. Verifikasi schema dan row counts.
5. Jalankan aggregate reconciliation.
6. Jalankan query readiness/snapshot.
7. Hapus DB restore setelah bukti disimpan dan owner menyetujui.

Catat RPO dan RTO berdasarkan hasil drill aktual. Jangan mengarang target tanpa keputusan owner.

## 7. Monitoring minimum

- API uptime/restarts.
- `/api/health/live` dan `/api/health/ready`.
- PostgreSQL availability, connections, locks, slow queries, disk size.
- Container CPU/memory.
- Disk free, backup age, backup result.
- API 4xx/5xx counts.
- Authentication failed attempts/rate limits.
- Scheduler/cron result.
- Web Push send/fail/expired subscription counts.

Log tidak boleh memuat data kas per transaksi atau informasi akun yang tidak diperlukan. Gunakan event category dan request ID.

## 8. Incident procedure

Jika diduga secret bocor, akses unauthorized, data tidak cocok, atau DB rusak:

1. Hentikan aktivitas berisiko bila perlu (misalnya mutating API/cron).
2. Lindungi bukti log tanpa menyalin secret.
3. Identifikasi scope dan waktu kejadian.
4. Rotasi secret/session yang terdampak.
5. Buat snapshot forensik sebelum repair bila aman.
6. Tentukan source of truth.
7. Jalankan recovery setelah approval owner.
8. Buat incident report dan tindakan pencegahan.
