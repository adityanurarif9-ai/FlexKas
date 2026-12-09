# VPS-FINAL-AUDIT — FlexKas

**Host:** flexbox-16419 · **IPv4:** 217.216.146.40 · **SSH:** port 20260 (root)
**Tanggal audit:** 2026-12-09 (UTC)

---

## 1. Host & OS

| Item | Nilai | Status |
|---|---|---|
| OS | Ubuntu 24.04.5 LTS | PASS |
| Kernel | 6.8.0-147-generic | PASS |
| Virtualisasi | KVM (QEMU) | PASS |
| Uptime | 23 hari | PASS |
| Load average | 0.90 / 0.67 / 0.57 | PASS |

## 2. Sumber daya

| Item | Nilai | Catatan |
|---|---|---|
| RAM total | 3,8 GiB | |
| RAM available | **2,2 GiB** | cukup untuk Coolify + FlexKas + FlexBox lain |
| Swap | **0 B** | tidak ada swap — jaga penggunaan memori |
| Disk `/` | 38 G, **24 G bebas (39% pakai)** | aman |
| vCPU | 2 | kompatibel dengan constraint compose FlexKas |

**Status:** PASS. Resource memadai; tidak ada tanda kehabisan.

## 3. Docker & Coolify

| Komponen | Versi | Status |
|---|---|---|
| Docker Engine | 29.10.1 | PASS |
| Docker Compose | v5.8.1 | PASS |
| Coolify | 4.7.10 | PASS |
| Traefik (`coolify-proxy`) | v3.7 | PASS (tidak diupdate saat deploy) |

## 4. Workload yang ada (HARUS dipreservasi)

| Container | Status | Peran |
|---|---|---|
| `coolify`, `coolify-db`, `coolify-redis`, `coolify-sentinel` | healthy | control plane |
| `coolify-proxy` (traefik) | healthy | 80/443/8080 |
| `4fndzksd…` flexbox-linktree (prod) | healthy | microsite.flexbox.web.id |
| `rnd8cgyvl…` flexbox-linktree (staging) | healthy | app FlexBox lain |
| `aswul0ozryb1hxawjfzjsnwj` (postgres:17-alpine) | healthy | DB Coolify |
| FlexKas prod `3sjrgloveqkqzir4fc6pgdhg` | postgres/api/web healthy, migrate Exited(0) | target deployment |

**Tidak ada workload lain yang disentuh.** Tidak ada `docker system prune`, tidak ada penghapusan volume/network.

## 5. Listener publik

| Port | Layani | Catatan |
|---|---|---|
| 80, 443, 443/udp | docker-proxy (traefik) | proxy global |
| 8080 | traefik dashboard | |
| 6001, 6002 | Coolify (terminal) | |
| 8000 | Coolify UI | |
| 22 | sshd | PTY exist (bukan port yang diubah) |
| ~~5432~~ | **tidak listen** | Postgres FlexKas privat |

## 6. Volume & jaringan

- `3sjrgloveqkqzir4fc6pgdhg_flexkas-postgres` — volume persisten FlexKas (terpasang `/var/lib/postgresql`, PGDATA `/var/lib/postgresql/18/docker`).
- 3 volume anonim sisa percobaan staging yang gagal (tidak menyimpan data berharga; dibiarkan, tidak dihapus).
- Network `database` internal untuk FlexKas; tidak ada DB di network publik.

## 7. Langganan VPS

- Expiry terlihat dari screenshot provider: **16 Desember 2026**.
- **NEEDS OWNER ACTION** — tidak bisa diverifikasi dari dalam VPS. Harap konfirmasi status perpanjangan di panel VPS Murah. Jika lewat, seluruh deployment berisiko.

## 8. Kesimpulan

**PASS.** VPS sehat, sumber daya cukup, seluruh workload lama utuh, FlexKas berjalan sebagai tambahan, bukan pengganti.
