# 05 — Codex VPS Operations Runbook

Dokumen ini adalah panduan operasional untuk Codex yang bekerja langsung pada VPS/Coolify. Semua langkah remote harus dilakukan hanya jika akses SSH/Coolify sah dan tersedia.

## 1. Perbedaan control plane dan workload

Coolify adalah control plane yang menyimpan konfigurasi project/resource dan mengoordinasikan deployment. Workload aplikasi berjalan sebagai Docker resources di server tujuan. Coolify mengelola server melalui SSH dan reverse proxy mengarahkan traffic HTTP ke container.

Referensi resmi:
- [How Coolify works](https://coolify.io/docs/core/how-coolify-works)
- [Docker Compose application deployment](https://coolify.io/docs/docs/applications/builds/docker-compose)
- [Coolify Services](https://coolify.io/docs/services/)
- [Manage a server](https://coolify.io/docs/core/infrastructure/servers/manage-server)

## 2. Initial safety checklist

Sebelum mengubah apa pun:

- Konfirmasi hostname dan public IP server.
- Konfirmasi server Coolify destination.
- Periksa server `localhost` yang sebelumnya tampil `Attention required`.
- Periksa status Docker daemon.
- Periksa disk free, RAM available, CPU load.
- Inventarisasi containers, volumes, networks, ports.
- Inventarisasi Projects/Environments/Resources di Coolify.
- Pastikan FlexBox dan My first project tetap ada.
- Catat waktu dan current state.

Read-only commands:

```bash
hostnamectl
uname -a
uptime
free -h
df -h
lsblk
docker version
docker compose version
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
docker volume ls
docker network ls
ss -lntup
```

Jangan menjalankan `env`, `printenv`, `docker inspect` tanpa filtering, atau `cat` file `.env` karena dapat membocorkan secret.

## 3. Coolify object model

Semua resources ditempatkan dalam:

```text
Project: FlexKas
Environment: staging
  Resource: Git-based Docker Compose application/stack
```

Setelah staging PASS, siapkan environment `production` secara terpisah.

Coolify saat ini membedakan:
- Git repository + Docker Compose build strategy: Application yang mengikuti Git branch/webhook.
- Docker Compose Empty: User-defined Service yang Compose definition-nya disimpan di Coolify, bukan ditarik dari repository.

Untuk FlexKas, pilih Git-based Compose bila opsi tersedia supaya Git menjadi source of truth.

## 4. Resource topology

```text
Coolify Project: FlexKas
  Environment: staging
    web     (public HTTP entry through Coolify proxy)
    api     (private application service)
    postgres (private database service + persistent volume)
```

Expose domain hanya pada `web`. Nginx menerima traffic dan mem-proxy `/api` ke API internal.

PostgreSQL dan API tidak perlu host-published ports. Internal Compose service names digunakan antar-container.

## 5. Network model

Rancangan network harus memenuhi:

- Web dapat dijangkau oleh Coolify reverse proxy.
- Web dapat menghubungi API.
- API dapat menghubungi PostgreSQL.
- API dapat membuat outbound HTTPS ke provider email/Web Push bila fitur tersebut aktif.
- PostgreSQL tidak bisa diakses langsung dari internet.

Jangan memasang `internal: true` pada satu-satunya network API jika API perlu outbound internet. Pola yang dapat diuji adalah API terhubung ke application/egress network dan DB network internal, sedangkan PostgreSQL hanya terhubung ke DB network internal.

Periksa cara Coolify menambahkan proxy/resource network pada versi yang sedang berjalan. Jangan menimpa network yang dikelola Coolify secara manual.

## 6. PostgreSQL service

Gunakan image PostgreSQL major 18 dengan patch version terkontrol. Jangan memilih `latest` tanpa kebijakan upgrade.

Persyaratan:
- Persistent volume khusus.
- Mount path mengikuti dokumentasi image PostgreSQL 18 yang dipilih.
- `pg_isready` healthcheck.
- Tidak ada public host port mapping 5432.
- Password kuat dibuat di secret manager.
- Owner/migration/runtime/backup roles dipisah.
- API menggunakan runtime role.
- Backup disimpan di luar container dan idealnya offsite.

Jangan menghapus atau mengganti volume PostgreSQL yang sudah berisi data. Pastikan volume target benar sebelum deployment.

## 7. Role database

Roles yang disarankan:

| Role | Kegunaan |
|---|---|
| `flexkas_owner` | Owner/schema ownership dan administrasi |
| `flexkas_migrator` | Menjalankan SQL migrations |
| `flexkas_api` | Runtime query minimal |
| `flexkas_backup` | Backup dengan hak yang diperlukan |

Runtime role tidak boleh superuser, CREATEDB, CREATEROLE, atau owner seluruh schema kecuali alasan teknis jelas dan direview.

Jangan gunakan credential `POSTGRES_USER` superuser sebagai `DATABASE_URL` API.

## 8. Compose deployment review

Sebelum Deploy, periksa Compose source:

- Tidak ada `ports: ["5432:5432"]`.
- Tidak ada password literal.
- Tidak ada `.env.local` copy.
- Tidak ada host bind mount ke `dist` yang tidak tersedia di server.
- Build context valid.
- Dockerfile path benar.
- `web` memiliki SPA fallback.
- Nginx `/api` proxy benar.
- API bind `0.0.0.0`.
- DB volume path benar untuk PostgreSQL 18.
- Healthcheck tidak membutuhkan package yang tidak ada di image.
- Graceful shutdown berjalan.
- Network model menyediakan DB private dan API egress.
- Scheduler staging tidak mengirim push nyata.

## 9. Resource budgeting

VPS: 2 vCPU / RAM 4 GB / 40 GB NVMe (sesuai screenshot; verifikasi aktual).

Jangan mengalokasikan seluruh RAM ke PostgreSQL/API. Sisakan headroom untuk Ubuntu, Docker, Coolify, reverse proxy, image builds, logs, dan cache.

Ukur dengan:

```bash
free -h
df -h
docker stats --no-stream
uptime
```

Jangan melakukan `docker system prune --volumes` atau cleanup volume otomatis.

## 10. Coolify deployment procedure

1. Buka Project FlexKas.
2. Pilih environment staging.
3. Buat Git-based Docker Compose resource dari repository.
4. Pilih `main` dan root Compose path yang benar.
5. Isi secret di Coolify UI.
6. Review generated Compose.
7. Deploy DB/API/web sesuai dependency.
8. Periksa deployment logs dan runtime logs.
9. Periksa service health.
10. Periksa domain belum diarahkan ke production.
11. Catat deployment SHA/resource IDs.

Jangan memodifikasi generated Coolify Compose files di host secara manual kecuali dokumentasi Coolify menyatakan itu jalur yang didukung. Edit source Compose di Git, commit, dan redeploy.

## 11. Host firewall and ports

Jangan mengubah firewall tanpa inventory dan approval.

Secara umum:
- SSH hanya dari sumber administrasi yang disetujui.
- HTTP/HTTPS diperlukan untuk public app bila domain aktif.
- PostgreSQL 5432 tidak dibuka ke publik.
- API port tidak dipublikasikan jika reverse proxy/web internal dapat mengaksesnya.
- Coolify dashboard sebaiknya memakai HTTPS dan akses dibatasi.

Jangan menebak port aktual Coolify/proxy. Baca konfigurasi saat ini.

## 12. Backup & restore

- Backup logical PostgreSQL (`pg_dump -Fc`) terjadwal.
- Backup off-host/offsite dan terenkripsi sesuai kemampuan.
- Checksum setiap backup.
- Retention diputuskan owner.
- Restore drill ke database kosong terpisah.
- Catat hasil serta RTO/RPO aktual.
- Jangan commit backup ke Git.

## 13. Troubleshooting

Jika server status `Attention required`:
- Baca detail error Coolify.
- Uji SSH connectivity.
- Uji Docker daemon.
- Periksa storage dan permission.
- Periksa sentinel/monitoring jika dipakai.
- Jangan reinstall Coolify/Docker sebagai tindakan pertama.

Jika deploy Compose gagal:
- Baca deployment logs.
- Verifikasi base directory dan Compose file path.
- Verifikasi build context relatif.
- Verifikasi Dockerfile path.
- Verifikasi required environment variables.
- Verifikasi service hostname/network.
- Jangan menghapus volume untuk “memperbaiki” deploy.

## 14. Required handover

Codex wajib mencatat:
- Server identity.
- Coolify version.
- Project/environment/resource names.
- Repository + branch + SHA.
- Internal ports.
- Domain assignment.
- Volume names/mounts.
- Network connections.
- DB role runtime.
- Health checks.
- Container status.
- Resource usage.
- Backup status.
- Known issues.

Tidak boleh mencatat raw passwords, private keys, API tokens, cookies, atau full connection strings.
