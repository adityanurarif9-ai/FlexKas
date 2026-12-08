# 00 — Global Rules for All FlexKas Agents

Aturan ini berlaku untuk OpenCode CLI, Codex App, Codex VPS, dan agent lain yang mengerjakan repository atau server FlexKas.

## 1. Prinsip utama

Urutan prioritas:

1. Data integrity.
2. Security.
3. Business-rule correctness.
4. Availability and recoverability.
5. Feature parity.
6. Performance and convenience.

Jangan mengorbankan keamanan atau integritas data demi deployment yang cepat.

## 2. Source of truth

- Repository: `https://github.com/adityanurarif9-ai/FlexKas`.
- Branch release: `main`.
- Dokumen roadmap: folder `.FlexKas-SelfHosted-Roadmap/`.
- Database development: PostgreSQL 18 lokal.
- Database production: PostgreSQL 18 di VPS melalui Coolify.
- Domain aplikasi: `flexkas.flexbox.web.id`.
- Timezone bisnis: `Asia/Jakarta`.

Sebelum bekerja, periksa apakah folder roadmap ini memang sudah berada di repository. Jika belum, jangan menganggapnya sudah committed.

## 3. Batasan migrasi Supabase

**Tidak ada migrasi data Supabase ke PostgreSQL.**

Supabase dipakai hanya sebagai referensi legacy untuk memahami business rules, schema lama, dan alur aplikasi selama masa pengembangan.

Larangan:

- Jangan export/import transaksi, wallet JSONB, iuran, delivery history, atau push subscriptions lama.
- Jangan menjalankan `pg_dump` terhadap Supabase untuk keperluan migrasi data aplikasi.
- Jangan menghapus, mengosongkan, menonaktifkan, atau mengubah Supabase production.
- Jangan memutus deployment Vercel lama selama aplikasi baru belum disetujui owner.
- Jangan mengklaim saldo lama sudah tersedia di PostgreSQL.

Data PostgreSQL baru dimulai dari state baru yang disetujui owner. Lima anggota dan role dibuat ulang melalui seed/bootstrap yang aman.

## 4. Identitas dan role FlexKas

Roster bisnis awal:

| `member_key` | Nama tampilan | Role |
|---|---|---|
| `adit` | Adit | `viewer` |
| `rainer` | Rainer | `viewer` |
| `kiandra` | Kiandra | `viewer` |
| `bima` | Bima | `viewer` |
| `fakhri` | Fakhri | `admin` |

Fakhri adalah satu-satunya admin/bendahara. Empat anggota lainnya hanya viewer.

Role wajib berasal dari database/backend. Jangan mempercayai role dari browser, localStorage, request body, atau metadata yang dapat dikendalikan pengguna.

Tidak ada public self-registration.

## 5. Password dan bootstrap akun

- Gunakan Argon2id untuk password hashing.
- Jangan membuat satu password yang sama untuk semua anggota.
- Jangan hardcode password ke source code, SQL seed, Dockerfile, Compose, README, atau Git.
- Jangan mengeluarkan password ke log CI/CD.
- Bootstrap pertama harus menghasilkan flow aktivasi/password setup yang aman, token sekali pakai, dan kedaluwarsa.
- Jika tooling sementara menghasilkan credential, simpan hanya pada file lokal yang di-ignore Git, batasi akses file, tampilkan sekali, dan minta owner menyimpan secara aman.
- Jangan mengasumsikan password Supabase dapat digunakan pada sistem baru.
- Jangan menjalankan ulang script setup akun yang dapat menimpa password tanpa membaca source dan memeriksa efeknya.

## 6. Git rules

Sebelum perubahan:

```bash
git status --short --branch
git branch --show-current
git log -8 --oneline
git remote -v
```

Aturan:

- Jangan menghapus perubahan pengguna.
- Jangan menjalankan `git reset --hard`, `git clean -fd`, atau force push.
- Stage file yang memang dikerjakan; hindari `git add .` secara membabi buta.
- Jalankan test dan build yang relevan sebelum commit.
- Commit perubahan besar secara terpisah.
- Push normal ke `origin main` hanya setelah memeriksa remote dan konflik.
- Jangan menyertakan `.env*`, database dump, backup, export, workbook, token, atau data keuangan.
- Jika remote `main` maju, fetch dan integrasikan dengan aman; jangan memaksa push.

Contoh commit:

```text
docs(roadmap): add self-hosted PostgreSQL deployment plan
feat(frontend): use standalone PostgreSQL API
feat(auth): migrate frontend to cookie sessions
feat(deploy): add Coolify production configuration
fix(deploy): harden PostgreSQL and container networking
docs(deploy): add production operations runbook
```

## 7. Local agent vs VPS agent

### Local coding agent

Bertanggung jawab pada source code, schema, migration, tests, Dockerfile/Compose, env examples, documentation, build, and Git.

Tidak boleh mengubah remote VPS, Coolify, firewall, DNS, atau production Supabase.

### Codex VPS agent

Bertanggung jawab memeriksa dan mengoperasikan VPS/Coolify hanya jika akses remote yang sah memang tersedia.

Wajib:

- Mengidentifikasi host dan target sebelum menjalankan command.
- Tidak mengasumsikan akses root.
- Memakai SSH key/credential manager yang disediakan secara aman.
- Tidak meminta pengguna mengirim password atau private key melalui chat.
- Menghindari perubahan global Docker/Coolify jika cukup membuat resource dalam Project FlexKas.
- Tidak menghapus resource existing.
- Tidak mempublikasikan port PostgreSQL.
- Tidak mengubah DNS kecuali Phase 5 dan owner telah memberi otorisasi.
- Jika akses tidak tersedia, buat checklist dan command manual; jangan mengklaim sudah melakukan perubahan.

## 8. Remote destructive actions

Command berikut dilarang tanpa backup, identifikasi target, dan persetujuan eksplisit:

- `docker system prune` (terutama `-a` atau `--volumes`).
- `docker volume prune`.
- `docker compose down -v`.
- `rm -rf` pada direktori aplikasi/Coolify/database.
- `DROP DATABASE`, `DROP SCHEMA`, `TRUNCATE` pada data yang bukan database test.
- Restart/reinstall Docker atau Coolify secara global.
- Mengubah SSH port, firewall, atau user SSH yang dapat memutus akses.
- Menghapus DNS record.

## 9. Status dan bukti

Gunakan status:

- `PASS`: ada bukti test/observasi yang berhasil.
- `BLOCKED`: ada prasyarat yang belum tersedia.
- `NOT RUN`: belum dijalankan.
- `NEEDS OWNER ACTION`: butuh keputusan/credential/approval owner.
- `FAIL`: pengujian dijalankan dan gagal.

Selalu bedakan source-code test, local integration test, staging test, dan production test.
