# DEPLOYMENT-EXECUTION-LOG — FlexKas

**Tanggal eksekusi:** 2026-12-08 → 2026-12-09 (UTC)
**Target produksi:** https://flexkas.flexbox.web.id
**Repo:** https://github.com/adityanurarif9-ai/FlexKas
**Branch:** `main`
**Commit ter-deploy:** `3c24f42c276029b9e2a25d7793263a8cb699dcbe`
**Commit `origin/main` saat audit:** `ad5b3967aa6983c98b0c0c82911f3f7155fc6a5c` (docs-only di atas commit ter-deploy)

Log ini menggabungkan (a) audit read-only yang dijalankan via SSH, (b) verifikasi ulang setelah restart server, dan (c) restore rehearsal. Semua operasi tulis dilakukan melalui Coolify (bukan stack duplikat tak terkelola).

---

## 1. Preflight lokal

| Cek | Hasil |
|---|---|
| `git status` | bersih, `main` = `origin/main` |
| `git log` awal | HEAD `65a23e3` |
| `git fetch` | `main` maju ke `ad5b396` (pekerjaan sesi sebelumnya) |
| `Get-Command ssh` | `C:\WINDOWS\System32\OpenSSH\ssh.exe` |
| Kunci privat | ada di `C:\Users\MyBook Hype AMD\.ssh\id_ed25519` |
| `COOLIFY_API_TOKEN` / `COOLIFY_BASE_URL` | **tidak ada** di shell → Coolify writes dilakukan via SSH + API Coolify sendiri |

## 2. Verifikasi SSH

```
ssh -i id_ed25519 -p 20260 root@217.216.146.40  →  root @ flexbox-16419
IdentitiesOnly=yes, BatchMode=yes (tanpa prompt passphrase)
```
**PASS.** Tidak ada `StrictHostKeyChecking=no`. Fingerprint host diverifikasi lewat klien standar.

## 3. Audit VPS (read-only)

Lihat `VPS-FINAL-AUDIT.md`. Ringkas: Ubuntu 24.04.5, RAM tersedia ~2,2 GiB, disk bebas 24 G (39% pakai), tanpa swap, Docker 29.10.1, Compose v5.8.1, Coolify 4.7.10.

## 4. Kenapa status awal `exited`

Aplikasi staging lama (`id=3`, uuid `minifi59hraf6wvquduhramx`) berstatus `exited`:

- `APP_ORIGIN` **NULL** di semua scope → `docker-compose.yml` memakai `${APP_ORIGIN:?...}` → `docker compose up` abort.
- Domain salah dipasang di service `migrate` (`docker_compose_domains={"migrate":...}`), bukan `web`.
- Tidak ada container FlexKas sama sekali, tidak ada volume bernama `flexkas-postgres`.

Bukti: `docker ps -a` (tidak ada container flexkas), `application_deployment_queues` (0 baris untuk app 3).

## 5. Aksi yang diselesaikan sesi sebelumnya (diverifikasi ulang)

Antara audit awal dan restart, environment `production` (id=6) dibuat dan aplikasi `flexkas-production` (id=4, uuid `3sjrgloveqkqzir4fc6pgdhg`) di-deploy berhasil dari commit `3c24f42`:

- Domain dipasang benar: `docker_compose_domains={"web":{"domain":"https://flexkas.flexbox.web.id"}}`.
- Env produksi lengkap: 5 password DB (distinct), `APP_ORIGIN`, `CRON_SECRET`, `VAPID_*`, `VITE_VAPID_PUBLIC_KEY`, `TRUST_PROXY`.
- 5 akun (`fakhri` admin, 4 viewer) di-replace ke kredensial asli owner secara transaksional (lihat `docs/PRODUCTION-LOGIN-FIX-REPORT.md`).
- Backup pra-perubahan dibuat.

## 6. Verifikasi ulang (sesi ini)

| Langkah | Hasil |
|---|---|
| `docker ps` 4 service FlexKas | `postgres` healthy, `migrate` Exited(0), `api` healthy, `web` healthy |
| `docker compose ls` project `3sjrgloveqkqzir4fc6pgdhg` | running(3), exited(1) — sesuai ekspektasi one-shot |
| `curl https://flexkas.flexbox.web.id/` | **200**, TLS verify ok, HSTS tidak ada |
| `/healthz` | **200** `ok` |
| `/api/health/live` | **200** `{"ok":true}` |
| `/api/health/ready` | **200** `{"ok":true,"database":"flexkas","role":"flexkas_api","version":"18.7 (Debian 18.7-1.pgdg12+5)"}` |
| `http://` → `https://` | **302** |
| TLS | CN `flexkas.flexbox.web.id`, Let's Encrypt (YR2), 2026-12-08 → 2027-03-08 |
| Postgres port | tidak ada pemetaan host, 5432 tidak listen |
| `/api/auth/register|signup|register` | 404 (tidak ada pendaftaran publik) |

## 7. Restore rehearsal (sesi ini)

Dump `flexkas-pre-replacement-20261208T210315Z.dump` (sha256 `b245c800…`) di-restore ke database sekali-pakai `flexkas_restore_rehearsal`, diverifikasi, lalu di-drop. Lihat `DATABASE-BACKUP-RESTORE.md`. **PASS.**

## 8. Perubahan kode

Tidak ada perubahan source pada sesi ini (semua temuan sudah diperbaiki di commit `3c24f42`/`608c8e4`/`88c66ec` sesi sebelumnya). Satu-satunya tambahan sesi ini adalah dokumen laporan di `.FlexKas-SelfHosted-Roadmap/reports/`.

## 9. Kesimpulan

Deployment produksi **LIVE dan tervalidasi**. Tidak ada server rebuild, tidak ada penghapusan workload lain, tidak ada stack duplikat di luar Coolify, tidak ada impor data Supabase.
