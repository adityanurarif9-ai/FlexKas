# COOLIFY-FINAL-STATE — FlexKas

**Coolify:** 4.7.10 · **Server:** id `0`, uuid `cfyjnljbrw3hl0by9ceno9xm` (localhost)
**Tanggal:** 2026-12-09 (UTC)

---

## 1. Proyek & environment

| Proyek | id | Environment | id | Catatan |
|---|---|---|---|---|
| FlexKas | 4 | staging | 5 | aplikasi lama, `exited` |
| FlexKas | 4 | production | 6 | **target deployment (AKTIF)** |
| FlexBox | 2 | production / staging | 2 / 3 | milik tim lain — tidak disentuh |
| My first project | 1 | production | 1 | tidak disentuh |
| pocproj | 3 | production | 4 | tidak disentuh |

## 2. Resource FlexKas

### Produksi (AKTIF) — **PASS**
| Field | Nilai |
|---|---|
| Nama | `flexkas-production` |
| id / uuid | 4 / `3sjrgloveqkqzir4fc6pgdhg` |
| Build pack | `dockercompose` |
| Git | `adityanurarif9-ai/FlexKas` @ `main` (`git_commit_sha=HEAD`) |
| Base directory | `/` |
| Compose file | `/docker-compose.yml` |
| Domain | `{"web":{"domain":"https://flexkas.flexbox.web.id"}}` — service `web`, port internal 80 |
| Status | `running:healthy` |
| Deploy terakhir | `finished` — commit `3c24f42c276029b9e2a25d7793263a8cb699dcbe` |

### Staging (lama, dibiarkan) — **NOT RUN**
| Field | Nilai |
|---|---|
| Nama | `flex-kas:main-oqepllpoosiuuwl6daij3x7l` |
| id / uuid | 3 / `minifi59hraf6wvquduhramx` |
| Status | `exited` |
| Sebab | `APP_ORIGIN` NULL + domain dipasang di service `migrate` |
| Keputusan owner | **Produksi saja** — staging tidak diaktifkan. Resource ini **tidak dihapus**. |

## 3. Sumber konfigurasi `web` produksi

| Sumber | Nilai yang tidak rahasia | Status |
|---|---|---|
| `APP_ORIGIN` | `https://flexkas.flexbox.web.id` | ada (build+run) |
| `APP_ORIGINS_EXTRA` | kosong | opsional |
| `TRUST_PROXY` | ada | runtime |
| `CRON_SECRET` | ada (312 char) | runtime-only |
| `RECOVERY_DELIVERY_URL` | **kosong** | tidak dikonfigurasi |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | ada | runtime |
| `VITE_VAPID_PUBLIC_KEY` | ada (baked ke build web) | build |
| `POSTGRES_ADMIN_PASSWORD`, `FLEXKAS_OWNER/MIGRATOR/API/BACKUP_PASSWORD` | ada, **5 nilai berbeda** | runtime-only |
| `SERVICE_FQDN_WEB`, `SERVICE_URL_WEB` | otomatis Coolify | |

**Catatan:** setiap variabel memiliki satu baris duplikat `is_preview=true` bernilai NULL (perilaku Coolify). Scope produksi (`is_preview=false`) yang dipakai; tidak berdampak.

## 4. Service compose produksi

| Service | Container | Status | Catatan |
|---|---|---|---|
| `postgres` | `postgres-3sjr…` | healthy | `flexkas-postgres:18.7`, privat |
| `migrate` | `migrate-3sjr…` | Exited(0) | one-shot, sukses |
| `api` | `api-3sjr…` | healthy | Express :8787 |
| `web` | `web-3sjr…` | healthy | nginx :80 |

## 5. Deploy

| Deployment | Commit | Status | Waktu |
|---|---|---|---|
| `3ai955bk16fjux2utzuk7org` | `3c24f42` | finished | 2026-12-08 20:44 |
| `b2wi2ybyyqpg7p9dn3eoavn3` | `608c8e4` | finished | 2026-12-08 18:46 |
| `4urpqsfwgejcvwg85yadyung` | `88c66ec` | failed | 2026-12-08 18:34 (sebelum perbaikan) |

`origin/main` kini `ad5b396` — **hanya menambah dokumen** (265 baris `.md`), tanpa perubahan source → image produksi fungsional identik. Tidak perlu redeploy untuk fungsionalitas.

## 6. Scheduled tasks

**NOT RUN / DISABLED** — 0 baris di `scheduled_tasks` untuk app 4. Endpoint `GET /api/internal/jobs/reminders` ada di `server/routes/reminders.js` tetapi belum dijadwalkan. Jadwal reminder harus ditetapkan owner dulu (jangan mengarang jam).

## 7. Kesimpulan

Resource produksi benar (Git-based Docker Compose, domain ke `web`:80), sehat, ter-deploy dari commit yang teruji. Tidak ada resource duplikat dibuat. Staging lama dibiarkan apa adanya.
