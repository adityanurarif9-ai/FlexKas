# STAGING-VALIDATION — FlexKas

**Tanggal:** 2026-12-09 (UTC)
**Hostname staging:** `https://staging.flexkas.flexbox.web.id`
**Status keseluruhan:** **NOT RUN (ditangguhkan — keputusan owner)**

---

## 1. Keputusan owner

Owner memilih **"Deploy production only for now"**. Karena itu:

- Hostname staging tidak dibuat/dipakai.
- Aplikasi staging lama (Coolify app `id=3`, `exited`) **dibiarkan**, tidak dihapus, tidak diperbaiki, tidak diaktifkan.
- Tidak ada duplikasi stack. Produksi tetap satu-satunya target aktif.

## 2. DNS staging

| Hostname | Hasil | Status |
|---|---|---|
| `staging.flexkas.flexbox.web.id` (A) | **NXDOMAIN** — tidak ada record | tdk dibuat |
| `flexkas.flexbox.web.id` (A) | `217.216.146.40` | ada, benar |

Per screenshot awal, A-record staging belum pernah terbentuk. Owner memilih melewatinya.

## 3. Kenapa staging asli pernah `exited`

Sama dengan temuan di produksi sebelum perbaikan:

1. `APP_ORIGIN` NULL → `${APP_ORIGIN:?}` membatalkan `docker compose up`.
2. `docker_compose_domains` salah dipasang ke service `migrate`.

Perbaikan yang sama (env + domain `web` + init SQL di-bake ke image) diterapkan pada resource **produksi**; staging tidak diselaraskan.

## 4. Cara mengaktifkan staging nanti (bila owner mau)

1. Tambah A-record `staging.flexkas` → `217.216.146.40`, TTL 3600.
2. Di Coolify app `id=3`: set `APP_ORIGIN=https://staging.flexkas.flexbox.web.id`, pasang domain ke service `web` port 80, tetapkan secret DB unik staging (terpisah dari produksi), redeploy.
3. Gunakan volume/DB terpisah (jangan berbagi dengan produksi).

Tidak dilakukan sekarang sesuai keputusan owner.

## 5. Status item

| Item | Status |
|---|---|
| Staging DNS | NOT RUN |
| Deploy staging | NOT RUN (ditangguhkan) |
| Validasi staging | NOT RUN |
| Produksi | **PASS** (lihat `PRODUCTION-RELEASE.md`) |

Catatan: seluruh kategori validasi yang diminta untuk staging (health, auth, RBAC, wallet, dsb.) sudah divalidasi terhadap **produksi** dengan bukti setara.
