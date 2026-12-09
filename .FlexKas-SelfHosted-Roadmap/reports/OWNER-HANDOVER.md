# OWNER-HANDOVER — FlexKas

**Tanggal:** 2026-12-09 (UTC)
**Aplikasi:** FlexKas — https://flexkas.flexbox.web.id
**Status:** **LIVE di produksi (fresh-start PostgreSQL 18)**

---

## 1. Yang bisa Anda lakukan sekarang

1. Buka https://flexkas.flexbox.web.id dari HP/laptop (tanpa VPN).
2. Login dengan email + password yang Anda berikan secara privat (file `.local-data/account-replacement.local.json`).
3. Fakhri = admin; Adit, Rainer, Kiandra, Bima = viewer (read-only).

> Kredensial **tidak pernah** dicetak di laporan/log/Git. Hanya di file lokal Anda.

## 2. Ringkasan status

| Area | Status |
|---|---|
| VPS & SSH | PASS |
| Coolify (4.7.10) | PASS |
| PostgreSQL 18.7 | PASS |
| Migrasi skema | PASS (3 migrasi) |
| Domain & TLS | PASS (valid s/d 2027-03-08) |
| Login 5 akun | PASS |
| RBAC admin/viewer | PASS |
| Wallet baca | PASS |
| Wallet tulis produksi | NOT TESTED (sengaja) |
| Web Push | PASS (terkonfigurasi) |
| Recovery email | NOT CONFIGURED |
| Scheduler reminder | DISABLED |
| Backup | PASS (restore rehearsal lolos) |
| Backup offsite | NEEDS OWNER ACTION |

## 3. Aksi yang perlu Anda lakukan

1. **Perpanjangan VPS** — screenshot provider menunjukkan expiry **16 Des 2026**. Konfirmasi di panel VPS Murah. Jika server mati, situs ikut mati.
2. **Distribusi password** — kirim ke tiap anggota lewat kanal privat.
3. **Smoke test transaksi** — buat 1 transaksi nyata via UI (sengaja tidak dibuatkan agar tidak ada data palsu).
4. **Backup offsite** — siapkan penyimpanan luar VPS.
5. **(Opsional) HSTS/CSP** — minta tambahkan header keamanan nginx.
6. **(Opsional) Recovery email** — set `RECOVERY_DELIVERY_URL` jika ingin reset password via email.
7. **(Opsional) Reminder** — tetapkan jadwal push di Coolify Scheduled Tasks.

## 4. Arsitektur singkat

```
Internet → Traefik (Coolify) → web (nginx :80)
                                  └─ /api/* → api (Express :8787) → PostgreSQL 18 (privat)
```

Empat service compose: `postgres`, `migrate` (one-shot), `api`, `web`.

## 5. Cara redeploy (commit baru)

1. `git push origin main`.
2. Coolify → project **FlexKas** → environment **production** → `flexkas-production` → Deploy.
3. Tunggu sampai `finished`, lalu cek:
   `curl https://flexkas.flexbox.web.id/api/health/ready`.

Commit ter-deploy sekarang: `3c24f42`. HEAD `origin/main` (`ad5b396`) hanya menambah dokumen.

## 6. Catatan penting

- **Jangan** jalankan `create-accounts.mjs` di produksi (akan menimpa hash password). Gunakan `scripts/replace-accounts.mjs` hanya bila perlu reset terkoordinasi.
- **Jangan** hapus volume `3sjrgloveqkqzir4fc6pgdhg_flexkas-postgres`.
- **Jangan** `docker system prune`.
- Data **bukan** dari Supabase; database fresh-start; saldo pembuka 0.
- Staging lama (Coolify app id=3) masih `exited`; dibiarkan sesuai keputusan Anda.

## 7. Kontak bantuan

Repo: https://github.com/adityanurarif9-ai/FlexKas
Laporan lengkap: `.FlexKas-SelfHosted-Roadmap/reports/`
