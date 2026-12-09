# PRODUCTION-RELEASE — FlexKas

**URL:** https://flexkas.flexbox.web.id
**Commit ter-deploy:** `3c24f42c276029b9e2a25d7793263a8cb699dcbe`
**Image:** `3sjrgloveqkqzir4fc6pgdhg_api|web|migrate:3c24f42c276029b9e2a25d7793263a8cb699dcbe`
**Tanggal rilis:** 2026-12-08, verifikasi ulang 2026-12-09 (UTC)

---

## 1. Ringkasan

Aplikasi FlexKas berjalan melalui Coolify dengan arsitektur yang diminta:

```
Traefik (Coolify)  →  web (nginx :80)  →  api (Express :8787)  →  PostgreSQL 18
                                              net privat
```

## 2. Kondisi service

| Service | Expected | Aktual | Status |
|---|---|---|---|
| postgres | Healthy | healthy, `flexkas-postgres:18.7` | PASS |
| migrate | Exited code 0 | Exited (0) | PASS |
| api | Healthy | healthy | PASS |
| web | Healthy | healthy | PASS |

## 3. Health & akses publik (dari luar VPS)

| Uji | Hasil | Status |
|---|---|---|
| `GET /healthz` | 200 `ok` | PASS |
| `GET /api/health/live` | 200 `{"ok":true}` | PASS |
| `GET /api/health/ready` | 200 `{"database":"flexkas","role":"flexkas_api","version":"18.7 …"}` | PASS |
| Root HTTPS | 200, HTML FlexKas, asset ber-hash termuat | PASS |
| `http://` → `https://` | 302 | PASS |
| TLS | CN `flexkas.flexbox.web.id`, Let's Encrypt YR2, valid s/d 2027-03-08 | PASS |
| SPA fallback / manifest | `/manifest.webmanifest`, `/assets/*` tidak di-cache SW untuk API/auth | PASS |

## 4. Basis data

| Item | Nilai | Status |
|---|---|---|
| Versi | PostgreSQL 18.7 (Debian) | PASS |
| Database | `flexkas` (owner `flexkas_owner`) | PASS |
| Role runtime API | `flexkas_api` (NOSUPERUSER, NOCREATEDB, NOCREATEROLE) | PASS |
| Migrasi | 3 file (`0001_initial_schema`, `0002_auth_accounts`, `0003_identity_mapping`) | PASS |
| Tabel | 13 | PASS |
| Data historis Supabase | **tidak diimpor** | PASS |
| Fresh-start | `flex_wallet.revision=1`, 0 transaksi, 0 iuran, `openingBalance=0` (default skema) | PASS |
| Port publik 5432 | tidak ada | PASS |

## 5. Akun & RBAC

Lima akun, tanpa pendaftaran publik (`/api/auth/register|signup` → 404):

| Akun | Peran |
|---|---|
| `fakhri@flexboxstudio.site` | **admin** |
| `adit@flexboxstudio.site` | viewer |
| `rainer@flexboxstudio.site` | viewer |
| `kiandra@flexboxstudio.site` | viewer |
| `bima@flexboxstudio.site` | viewer |

Bukti login (API + browser Playwright, dari `docs/PRODUCTION-LOGIN-FIX-REPORT.md`): kelima akun **200**, cookie `flexkas_session` HttpOnly + Secure + SameSite=Lax. RBAC: admin lolos gerbang otorisasi mutasi wallet (400 karena body invalid), 4 viewer **403**. Tidak ada transaksi palsu dibuat.

## 6. Rekonsiliasi commit

- **Ter-deploy & teruji:** `3c24f42`.
- **`origin/main` HEAD:** `ad5b396` = `3c24f42` + 1 file dokumen saja (`git diff --stat 3c24f42 ad5b396` → 1 file, +265).
- Karena perbedaan hanya dokumen, image produksi fungsional identik dengan HEAD. Redeploy tidak diperlukan untuk fungsionalitas; bisa dilakukan kapan saja tanpa risiko.

## 7. Domain & DNS

- `flexkas.flexbox.web.id` → `217.216.146.40` (ada, tidak diubah).
- Domain Coolify dipasang ke service `web`, port internal 80.
- API dan PostgreSQL **tidak** dipublikasikan.
- Nameserver & record lain tidak diubah.

## 8. Status fitur

| Fitur | Status |
|---|---|
| Frontend web | PASS |
| API via `/api` (same-origin) | PASS |
| Koneksi DB + migrasi | PASS |
| Login | PASS |
| Otorisasi admin/viewer | PASS |
| Wallet baca | PASS |
| Wallet tulis (persistensi nyata) | **NOT TESTED** (sengaja — tidak membuat transaksi palsu) |
| Ekspor/impor & laporan | Lolos build/test; tidak diuji tulis di produksi (lihat catatan) |
| Web Push (VAPID) | PASS (terkonfigurasi; tidak ada pengiriman nyata) |
| Recovery email | NOT CONFIGURED (`RECOVERY_DELIVERY_URL` kosong) |
| Scheduler reminder | DISABLED (belum ada jadwal) |

## 9. Kesimpulan

**PRODUCTION RELEASE: PASS.** Aplikasi dapat diakses publik tanpa VPN/tunnel. Tidak ada data Supabase dibawa, tidak ada saldo pembuka karangan.
