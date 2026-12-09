# SECURITY-REVIEW — FlexKas

**Tanggal:** 2026-12-09 (UTC)
**Lingkup:** konfigurasi deployment produksi, RBAC DB, transport, cookie, rahasia.

---

## 1. Ringkasan temuan

| # | Temuan | Severity | Status |
|---|---|---|---|
| 1 | Tidak ada header `Strict-Transport-Security` (HSTS) | Rendah | **NEEDS OWNER ACTION / INFO** |
| 2 | Tidak ada `Content-Security-Policy` | Rendah–Sedang | **NEEDS OWNER ACTION** |
| 3 | `RECOVERY_DELIVERY_URL` kosong → email recovery tidak berfungsi | Info | NOT CONFIGURED (disengaja) |
| 4 | Scheduler reminder belum ada | Info | DISABLED |
| 5 | Backup belum offsite & belum terjadwal | Sedang | **NEEDS OWNER ACTION** |
| 6 | Variabel env punya baris duplikat `is_preview` NULL | Info | Bukan masalah (scope produksi dipakai) |
| 7 | Resource staging lama `exited` masih ada | Info | dibiarkan (keputusan owner) |

Tidak ditemukan kerentanan kritis. Tidak ada rahasia yang tercetak di log/laporan/Git.

## 2. Kontrol yang LULUS

| Kontrol | Bukti | Status |
|---|---|---|
| TLS modern | Let's Encrypt, TLSv1.3, verifikasi klien ok | PASS |
| HTTP→HTTPS | 302 ke `https://flexkas.flexbox.web.id/` | PASS |
| Session cookie | `flexkas_session`: HttpOnly, Secure, SameSite=Lax, Path=/ | PASS |
| Auth response cache | `cache-control: no-store` pada respons auth | PASS |
| Header minor | `x-content-type-options: nosniff`, `referrer-policy: no-referrer`, `cross-origin-resource-policy: same-origin` | PASS |
| Kebocoran data | Tidak ada rahasia frontend di `dist`; tidak ada `api`/auth response di service worker cache | PASS |
| Portal DB | 5432 tidak dipublikasikan; network DB `internal: true` | PASS |
| Least privilege DB | `flexkas_api` NOSUPERUSER/NOCREATEDB/NOCREATEROLE; DDL hanya `flexkas_migrator`; superuser hanya bootstrap | PASS |
| Rotasi rahasia | 5 password DB unik (5 nilai berbeda, terverifikasi md5 distinct) | PASS |
| Domain → service | Hanya `web:80` publik; `api`/`postgres` tidak | PASS |
| Tidak ada pendaftaran publik | `/api/auth/register|signup|register` → 404 | PASS |
| SSH key | Kunci hanya di mesin lokal; tidak disalin ke VPS/Git/container | PASS |
| StrictHostKeyChecking | tidak pernah di-`no` | PASS |
| Perintah berbahaya | Tidak ada prune, `down -v`, `rm -f`, hapus volume | PASS |

## 3. Rekomendasi (owner)

1. Tambahkan HSTS dan CSP melalui conf nginx `web` (rebuild image, push commit, redeploy). Contoh minimal HSTS: `add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;`.
2. Konfigurasi `RECOVERY_DELIVERY_URL` bila ingin reset password via email.
3. Tetapkan jadwal reminder di Coolify Scheduled Tasks bila siap.
4. Aktifkan backup terjadwal + salinan offsite.

## 4. Hal yang sengaja TIDAK dilakukan

- Tidak mengupgrade/merestart Traefik global.
- Tidak rebuild Docker daemon.
- Tidak menghapus volume staging lama (bisa jadi bukti).
- Tidak mengaktifkan reminder otomatis (agar tidak mengirim push nyata ke tim).
- Tidak mengubah DNS nameserver atau record lain.

## 5. Kesimpulan

**PASS dengan catatan.** Postur keamanan produksi baik untuk fase rilis (fresh DB, akses terbatas 5 akun, TLS valid, DB least-privilege dan privat). Ditambah HSTS/CSP + backup offsite untuk naik ke tingkat yang lebih tinggi.
