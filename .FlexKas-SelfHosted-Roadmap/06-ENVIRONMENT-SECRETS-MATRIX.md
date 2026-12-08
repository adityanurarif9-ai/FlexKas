# 06 — Environment Variables & Secrets Matrix

Gunakan dokumen ini untuk menyamakan konfigurasi development, staging, dan production. Nilai asli tidak boleh ditulis dalam dokumen atau Git.

## 1. Frontend build-time variables

| Variable | Kegunaan | Secret? |
|---|---|---|
| `VITE_API_BASE_URL` | Kosong untuk same-origin `/api`; atau URL API bila arsitektur memang mengharuskan | Tidak, tetapi hindari cross-origin tanpa alasan |
| `VITE_VAPID_PUBLIC_KEY` | Public VAPID key untuk subscribe browser | Tidak |

Jangan masukkan:
- `DATABASE_URL`.
- Password database.
- JWT/session signing secrets.
- `VAPID_PRIVATE_KEY`.
- Supabase service role key.
- Email provider API key.

## 2. Backend runtime variables

| Variable | Kegunaan | Catatan |
|---|---|---|
| `NODE_ENV` | `development`, `staging`, `production` | Sesuaikan |
| `HOST` | Bind interface; `0.0.0.0` dalam container | Jangan bind `127.0.0.1` dalam container bila proxy perlu akses |
| `PORT` | Port internal API | Ikuti source/Dockerfile |
| `DATABASE_URL` | PostgreSQL connection string | Secret; internal hostname |
| `DATABASE_POOL_MAX` | Pool cap | Sesuaikan VPS 2 vCPU/4 GB |
| `DATABASE_SSL` | TLS ke DB jika diperlukan | Ikuti network deployment |
| `APP_ORIGIN` | Origin canonical | Production: `https://flexkas.flexbox.web.id` |
| `APP_ORIGINS` | Allowlist origin eksplisit | Hindari wildcard |
| `JWT_ACCESS_SECRET` / signing key | Hanya jika desain auth menggunakannya | Secret; gunakan key kuat |
| `SESSION_SECRET` | Hanya jika implementasi memerlukannya | Secret |
| `VAPID_PUBLIC_KEY` | Web Push public key | Boleh dibundle ke frontend |
| `VAPID_PRIVATE_KEY` | Web Push signing key | Secret backend only |
| `VAPID_SUBJECT` | VAPID contact URI | Bukan secret |
| `RECOVERY_DELIVERY_URL` | Email/recovery relay | Dapat memuat credential; secret |
| `CRON_SECRET` | Scheduler authentication | Secret |
| `LOG_LEVEL` | Logging | Jangan log credentials |

Nama variable harus mengikuti implementasi aktual. Jangan menambahkan nama environment hanya karena tercantum di dokumen jika kode tidak menggunakannya.

## 3. PostgreSQL initialization variables

| Variable | Kegunaan |
|---|---|
| `POSTGRES_DB` | Nama database service |
| `POSTGRES_USER` | Bootstrap owner/admin user image |
| `POSTGRES_PASSWORD` | Bootstrap password secret |

`POSTGRES_USER` bukan runtime API account. Buat role `flexkas_api` dengan hak minimum dan gunakan kredensial tersebut pada backend.

## 4. Database roles

| Role | Digunakan oleh |
|---|---|
| `flexkas_owner` | Administrasi dan ownership |
| `flexkas_migrator` | Migration deployment job |
| `flexkas_api` | Node.js runtime |
| `flexkas_backup` | Backup automation sesuai privilege yang diperlukan |

Tidak semua environment harus memakai nama persis ini, tetapi role separation harus dipertahankan.

## 5. Secret generation

- Generate secret dengan cryptographically secure random generator.
- Minimal entropy mengikuti kebutuhan algoritma.
- Jangan gunakan password dari dokumentasi atau contoh.
- Jangan gunakan secret yang sama untuk staging dan production.
- Simpan di Coolify environment/secrets atau secret manager.
- Jangan mencetak seluruh environment ke log.
- Rotasi jika secret pernah masuk Git/chat/screenshot.

## 6. Local `.env.local`

- Wajib di-ignore Git.
- Tidak boleh masuk Docker image.
- Jangan upload ke GitHub.
- Gunakan `.env.example` hanya untuk nama variable dan placeholder.
- Jangan kirim connection string ke ChatGPT, issue publik, atau screenshot.

## 7. Production environment checklist

- [ ] `APP_ORIGIN=https://flexkas.flexbox.web.id`.
- [ ] `APP_ORIGINS` hanya memuat origin yang diperlukan.
- [ ] Cookie Secure aktif di HTTPS.
- [ ] HttpOnly aktif.
- [ ] SameSite sesuai threat model.
- [ ] API memakai `flexkas_api`.
- [ ] DB hostname internal Coolify.
- [ ] DB port tidak public.
- [ ] VAPID private key backend only.
- [ ] Recovery delivery provider valid atau recovery belum diaktifkan.
- [ ] Cron secret kuat dan tidak masuk frontend.
- [ ] Tidak ada secret di build output.
