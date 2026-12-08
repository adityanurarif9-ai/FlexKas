# FlexKas — Laporan Deployment Production

Tanggal: 2026-12-08 (UTC)
Target: `https://flexkas.flexbox.web.id`
Repositori: `adityanurarif9-ai/FlexKas@main`
Commit yang berjalan di production: `608c8e4`
Coolify application: `flexkas-production` (`3sjrgloveqkqzir4fc6pgdhg`), environment `production`.

> Status keseluruhan: **DEPLOYED BUT PARTIALLY FUNCTIONAL**

Aplikasi, database, autentikasi, dan API **berjalan dan sudah diverifikasi end-to-end di
dalam jaringan internal**. Yang **belum** berfungsi adalah **jalur publik HTTPS**:
domain `flexkas.flexbox.web.id` belum terdaftar di gateway penyedia VPS, sehingga
traffic publik tidak pernah sampai ke Traefik dan Let's Encrypt tidak bisa
menyelesaikan HTTP-01 challenge. Ini murni **blokir eksternal di pihak penyedia** — lihat §5.

---

## 1. Arsitektur yang terpasang

```text
Browser / PWA
  └─ https://flexkas.flexbox.web.id          (BELUM aktif — blokir penyedia, §5)
      └─ Coolify Proxy (Traefik v3.7, TLS di sini)
          └─ web  (nginx:1.30, internal :80)      ← service PENERIMA DOMAIN
              ├─ aset statis Vite + SPA fallback
              └─ /api/*  →  api:8787  (Express 5, privat)
                              └─ postgres:5432 (PostgreSQL 18.7, privat, network `internal`)
```

| Service | Image | Status | Catatan |
|---|---|---|---|
| `postgres` | `flexkas-postgres:18.7` (build dari `docker/postgres.Dockerfile`) | Up (healthy) | Volume `3sjrgloveqkqzir4fc6pgdhg_flexkas-postgres` |
| `migrate` | `flexkas-api` | Exited (0) | One-shot, 3 migrasi teraplikasi |
| `api` | `flexkas-api` | Up (healthy) | `0.0.0.0:8787`, tidak dipublikasikan ke host |
| `web` | `flexkas-web` | Up (healthy) | `:80` internal, domain ter-map ke service ini |

- Tidak ada service yang membuka `ports:` ke host. PostgreSQL **tidak** terekspos publik.
- `migrate` berstatus `Exited (0)` adalah **normal** untuk job one-shot.

---

## 2. Perbaikan kode yang diperlukan agar bisa deploy

Selama deployment ditemukan dan diperbaiki:

### 2.1 Tooling akun tidak ikut ke image runtime (`88c66ec`)
`scripts/create-accounts.mjs`, `reset-password.mjs`, `link-recovery-emails.mjs` tidak
di-`COPY` ke stage runtime, dan `/app` dimiliki `root` sementara container berjalan
sebagai `node`. Akibatnya bootstrap akun mustahil. Diperbaiki dengan `COPY` ketiga
skrip + `chown -R node:node /app/.local-data /app/scripts`.

### 2.2 Init SQL PostgreSQL di-*bind mount* relatif (`608c8e4`)
Deployment pertama (`4urpqsfwgejcvwg85yadyung`) **gagal**: `postgres` tidak pernah
healthy.

- Sebab: Coolify menjalankan `docker compose` dengan `--project-directory` menunjuk
  direktori aplikasinya sendiri (`/data/coolify/applications/<uuid>`), bukan direktori
  checkout. Karena `./docker/postgres-init/01-flexkas-roles.sql` tidak ada di sana,
  Docker membuatnya sebagai **direktori kosong**, lalu entrypoint gagal:
  `could not read from input file: Is a directory`. Cluster terinisialisasi **tanpa**
  role `flexkas_*`, dan healthcheck Postgres tidak pernah lolos.
- Perbaikan: skrip init di-`COPY` ke image (`docker/postgres.Dockerfile`,
  `FROM postgres:18.7-bookworm`), compose memakai `build:` + `image: flexkas-postgres:18.7`.
  Tidak ada lagi *bind mount* host yang bergantung pada direktori kerja.
- Regression test ditambahkan di `tests/deploy-config.mjs`.

---

## 3. Verifikasi deployment (output perintah nyata)

### 3.1 Deployment kedua berhasil

```text
=== queue rows ===
 id |     deployment_uuid      |  status  |  commit  
----+--------------------------+----------+----------
 13 | b2wi2ybyyqpg7p9dn3eoavn3 | finished | 608c8e4e
=== app status === running:healthy
=== containers ===
web-...-20261208T184556       Up (healthy)
api-...-20261208T184556       Up (healthy)
migrate-...-20261208T184556   Exited (0)
postgres-...-20261208T184556  Up (healthy)
```

### 3.2 Lapisan aplikasi (melalui nginx `web:80`)

| Pemeriksaan | Hasil |
|---|---|
| `GET /` | `200`, `<title>FlexKas — Kas Tim Flexbox</title>` |
| `GET /healthz` | `200` → `ok` |
| `GET /api/health/live` | `200` → `{"ok":true}` |
| `GET /api/health/ready` | `200` → `{"ok":true,"database":"flexkas","role":"flexkas_api","version":"18.7 ..."}` |
| `GET /api/auth/me` (tanpa cookie) | `401` |
| `GET /deep/spa/route` (refresh SPA) | `200`, `text/html` |
| `GET /manifest.webmanifest` | `200` |
| `GET /sw.js` | `200` |
| `GET /reset-password.html` | `200` |
| `GET /assets/app-*.js` | `200` |

`/api/health/ready` adalah bukti nyata koneksi **API → PostgreSQL** dengan role
runtime `flexkas_api` (bukan superuser).

### 3.3 Database

```text
role: flexkas_api, flexkas_backup, flexkas_bootstrap, flexkas_migrator, flexkas_owner
tabel di schema public: 13
  app_password_reset_tokens, app_refresh_sessions, app_users, audit_events,
  flex_members, flex_push_subscriptions, flex_push_test_limits,
  flex_reminder_deliveries, flex_transaction_deliveries, flex_transaction_events,
  flex_wallet, migration_identity_map, schema_migrations
schema_migrations:
  0001_initial_schema.sql        applied 2026-12-08 18:46:22+00
  0002_auth_accounts.sql         applied 2026-12-08 18:46:22+00
  0003_identity_mapping.sql      applied 2026-12-08 18:46:22+00
```

Pemisahan role terverifikasi: API memakai `flexkas_api` (DML saja), `migrate` memakai
`flexkas_migrator` (pemilik schema), backup memakai `flexkas_backup`
(`pg_read_all_data`), dan `flexkas_bootstrap` hanya untuk inisialisasi cluster.

### 3.4 End-to-end fungsional

| # | Skenario | Harapan | Hasil |
|---|---|---|---|
| 1 | Login admin (`fakhri`) | `200` + cookie sesi | `200` |
| 2 | Atribut cookie | `HttpOnly`, `SameSite=Lax`, `Secure`, `Max-Age=2592000` | sesuai |
| 3 | `GET /api/auth/me` dengan sesi | `200` + profil | `200`, `member_key=fakhri`, `access_role=admin` |
| 4 | `GET /api/auth/me` tanpa sesi | `401` | `401` |
| 5 | Login viewer (`adit`) + `/api/wallet`, `/api/members` | `200` | `200`, `access_role=viewer` |
| 6 | Viewer `PUT /api/wallet` | `403` | `403` "Hanya Fakhri sebagai admin ..." |
| 7 | Admin `PUT /api/wallet` revision benar | `200`, revision bertambah | `200`, `revision 0 → 1` |
| 8 | Admin `PUT` revision basi (replay) | `409` | `409` "Kas sudah berubah. Muat ulang ..." |
| 9 | Admin `PUT` state tidak valid | `400` | `400` "Format kas tidak valid" |
| 10 | `PUT` tanpa cookie | `401` | `401` |
| 11 | `POST /api/auth/logout` lalu pakai cookie lama | `200` lalu `401` | sesuai |
| 12 | Brute-force login (12 percobaan salah) | `429` | `429` muncul (rate limit aktif) |
| 13 | Restart `api`/`web`/`postgres` | Data bertahan | `revision=1`, `users=5`, volume ada, semua healthy |

Bukti tambahan: `audit_events` mencatat `auth.login`; `app_refresh_sessions` menyimpan
**hash** token (bukan token mentah); sesi tertahan setelah restart.

### 3.5 Backup

```text
pg_dump -h 127.0.0.1 -U flexkas_backup -d flexkas -Fc   →  55 KB, 13 entri TABLE DATA
pg_restore -l <dump>                                    →  daftar objek terbaca
plain SQL --data-only (app_users, flex_wallet)          →  isi terbaca
```

Role `flexkas_backup` mampu mem-backup seluruh schema, sesuai desain.

### 3.6 Akun

5 akun dibuat (`fakhri`, `adit`, `rainer`, `kiandra`, `bima`), status `active`,
hash Argon2id tersimpan. Kredensial ditulis ke file `0600`
(`/app/.local-data/akun-flexkas-<stamp>.txt`) di dalam container `api` dan
**tidak pernah** dicetak ke log atau laporan ini. Ambil dan hapus filenya:

```bash
docker exec -u node <api-container> cat /app/.local-data/akun-flexkas-*.txt
docker exec -u node <api-container> rm -f /app/.local-data/akun-flexkas-*.txt
```

---

## 4. Konfigurasi production yang dipakai

| Item | Nilai |
|---|---|
| Project / Environment | `FlexKas` / `production` (id 6) |
| Application | `flexkas-production` (`3sjrgloveqkqzir4fc6pgdhg`) |
| Build pack | Docker Compose (`/docker-compose.yml`, base dir `/`, branch `main`) |
| Domain map | `{"web":{"domain":"https://flexkas.flexbox.web.id"}}` |
| Env vars | 12 kunci terisi (5 password DB, `APP_ORIGIN`, `RECOVERY_DELIVERY_URL`, `CRON_SECRET`, 3 `VAPID_*` + `VITE_VAPID_PUBLIC_KEY`) |
| Secret storage | Coolify encrypted env vars + `/root/.config/flexbox/flexkas-production.env` (`0600`) |

Tidak ada `DATABASE_URL`, `NODE_ENV`, `HOST`, atau `PORT` yang diset manual — semuanya
berasal dari compose.

---

## 5. Blokir eksternal: domain belum terdaftar di gateway penyedia

### Gejala

```text
HTTP  http://flexkas.flexbox.web.id/            → 404 (badan: "Domain belum terhubung ke VPS")
HTTP  http://flexbox.web.id/                    → 404 (badan sama)
HTTP  http://microsite.flexbox.web.id/          → 302 ke HTTPS (domain terdaftar & punya sertifikat)
HTTPS https://flexkas.flexbox.web.id/           → koneksi TLS diputus (tanpa sertifikat)
```

Traefik di dalam VPS sendiri **sudah benar**:

```text
curl -H 'Host: flexkas.flexbox.web.id' http://127.0.0.1/healthz   → 302 ke https
curl -H 'Host: flexkas.flexbox.web.id' http://127.0.0.1/          → 302 ke https
curl -H 'Host: flexkas.flexbox.web.id' http://127.0.0.1/.well-known/acme-challenge/<token>
                                                                  → 404 (tidak ada challenge aktif)
```

Log Traefik:

```text
ERR Unable to obtain ACME certificate for domains=flexkas.flexbox.web.id
    acme: error: 403 ... Invalid response from
    http://flexkas.flexbox.web.id/.well-known/acme-challenge/<token>: 404
```

### Diagnosis

- DNS **sudah benar**: `flexkas.flexbox.web.id → 217.216.146.40` (A record).
- Traefik labels, network, dan router untuk `web:80` sudah benar (`traefik.enable=true`,
  rule `Host(...) && PathPrefix(...)`, `redirect-to-https`, resolver `letsencrypt`), dan
  Traefik dapat menjangkau `web:80` (`200 ok`) dari network aplikasi.
- Namun permintaan **publik** ke port 80 tidak sampai ke Traefik: yang menjawab adalah
  **gateway penyedia VPS**, yang hanya meneruskan domain yang sudah **didaftarkan** di
  panel layanan ("detail VPS → Domain"). `microsite.flexbox.web.id` terdaftar (berfungsi),
  `flexkas.flexbox.web.id` **belum**.
- Karena challenge tidak pernah sampai ke Traefik, Let's Encrypt tidak bisa menerbitkan
  sertifikat, sehingga HTTPS juga tidak pernah aktif.
- Ini konsisten dengan dokumentasi insiden sebelumnya di VPS yang sama
  (`/opt/flexbox/.docs/PHASE_8U_PUBLIC_ACCEPTANCE_REPORT.md`,
  `PHASE_8S_DOMAIN_HTTPS_REPORT.md` — "BLOCKED — PROVIDER ACTION REQUIRED").

### Tindakan yang diperlukan (di luar kendali akses saat ini)

1. Pemilik server mendaftarkan `flexkas.flexbox.web.id` pada **panel layanan VPS →
   Detail VPS → Domain** (langkah yang sama seperti saat mendaftarkan
   `microsite.flexbox.web.id`).
2. Tunggu propagasi gateway (± beberapa menit).
3. Setelah gateway meneruskan domain:
   - Traefik akan otomatis menyelesaikan HTTP-01 dan menerbitkan sertifikat
     (`acme.json` saat ini hanya berisi `microsite.flexbox.web.id`, `www.microsite...`).
   - Bila sertifikat belum terbit dalam ~10 menit, restart container `web` aplikasi
     FlexKas (bukan proxy, bukan aplikasi lain) untuk memicu ulang.
4. Verifikasi ulang:
   ```bash
   curl -sS -o /dev/null -w '%{http_code}\n' http://flexkas.flexbox.web.id/         # 302
   curl -sS -w ' [%{http_code}]\n' https://flexkas.flexbox.web.id/healthz            # ok [200]
   curl -sS -w ' [%{http_code}]\n' https://flexkas.flexbox.web.id/api/health/ready   # {"ok":true,...}
   ```

Tidak ada perubahan DNS yang perlu dilakukan, dan **tidak ada** perubahan yang boleh
dilakukan pada proxy/aplikasi lain (FlexBox, microsite) di host ini.

---

## 6. Operasional

### Melihat status
```bash
curl -sS -H "Authorization: Bearer $COOLIFY_TOKEN" \
  http://127.0.0.1:8000/api/v1/applications/3sjrgloveqkqzir4fc6pgdhg
```

### Bootstrap / reset akun
```bash
# buat akun yang belum punya password (idempoten)
docker exec -u node <api-container> node scripts/create-accounts.mjs fakhri adit rainer kiandra bima
# rotasi satu akun
docker exec -u node <api-container> node scripts/create-accounts.mjs fakhri --rotate
```

### Backup
```bash
docker exec postgres-... sh -c \
  'PGPASSWORD="$FLEXKAS_BACKUP_PASSWORD" pg_dump -h 127.0.0.1 -U flexkas_backup -d flexkas -Fc -f /tmp/flexkas.dump'
docker cp postgres-...:/tmp/flexkas.dump ./flexkas-$(date +%F).dump
# simpan salinan terenkripsi di luar host; uji restore hanya di role non-production
```

### Yang **tidak boleh** dilakukan
- `docker compose down -v`, `docker volume prune`, `system prune --volumes`.
- `DROP DATABASE` / `DROP SCHEMA` / menghapus volume `*_flexkas-postgres`.
- Menyetel `DATABASE_URL` di level aplikasi (merusak pemisahan role).
- Mengubah password DB lewat Coolify lalu berharap role ikut berubah — init SQL hanya
  jalan pada cluster kosong.
- Menyentuh proxy, DNS `flexbox.web.id`, atau aplikasi FlexBox/microsite.

---

## 7. Sisa pekerjaan

| Item | Status |
|---|---|
| Deploy stack 4 service | Selesai (healthy) |
| Migrasi skema | Selesai (`0001`–`0003`) |
| Autentikasi, otorisasi, sesi | Terverifikasi |
| Kas: baca/tulis + konflik revisi | Terverifikasi |
| Persistensi antar restart | Terverifikasi |
| Backup `pg_dump` | Terverifikasi |
| HTTPS publik | **Blokir penyedia** (§5) |
| Web Push / pengingat end-to-end | Belum diuji (butuh browser + HTTPS publik) |
| Pemulihan email (`RECOVERY_DELIVERY_URL`) | Terkonfigurasi; pengiriman belum diuji |

Setelah domain terdaftar di panel penyedia, sisa item di atas dapat diselesaikan tanpa
perubahan kode.
