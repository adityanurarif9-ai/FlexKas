# 07 — Acceptance Criteria, Rollback & Handover

## 1. Phase 3 acceptance

### Frontend/backend
- [ ] Tidak ada Supabase runtime dependency.
- [ ] Login dan current session menggunakan API standalone.
- [ ] Session cookie aman dan tidak disimpan sebagai token JS-accessible.
- [ ] Logout/revoke bekerja.
- [ ] Change password bekerja.
- [ ] Recovery endpoint aman dan email delivery diuji atau dibatasi secara eksplisit.
- [ ] Semua endpoint memiliki auth/authorization/validation yang sesuai.

### Database/business logic
- [ ] PostgreSQL 18 integration tests lulus.
- [ ] Lima member tersedia.
- [ ] Fakhri admin tunggal.
- [ ] Viewer tidak dapat melakukan mutasi.
- [ ] Wallet JSONB dan revision/CAS bekerja.
- [ ] Transaksi income/expense dan saldo benar.
- [ ] Saldo tidak negatif.
- [ ] Dues weekly/installment/advance/overpayment/year rollover lulus.
- [ ] Laporan monthly/yearly benar.
- [ ] Excel import preview/validation/backup/restore lulus.
- [ ] Notification inbox bekerja.
- [ ] Push subscription dan reminder idempotent.
- [ ] PWA/service worker tidak cache API/auth response.

### Data policy
- [ ] Tidak ada data Supabase yang diimpor.
- [ ] Opening balance kosong/ditetapkan owner.
- [ ] Lima akun dibuat dengan bootstrap aman.
- [ ] Owner memahami histori lama tetap berada di Supabase.

## 2. Phase 4 acceptance

- [ ] VPS aktual diverifikasi.
- [ ] Coolify server health diselesaikan.
- [ ] Project `FlexKas` dibuat.
- [ ] Environment `staging` dibuat.
- [ ] Git-based Compose resource terhubung ke repo/branch/SHA.
- [ ] Web/API/PostgreSQL services terdefinisi.
- [ ] PostgreSQL 18 memakai persistent volume benar.
- [ ] Tidak ada public port 5432.
- [ ] Runtime DB role least-privilege.
- [ ] API memiliki DB network dan outbound path yang dibutuhkan.
- [ ] Healthcheck lulus.
- [ ] Restart container tidak menghilangkan data.
- [ ] Backup strategy disiapkan.
- [ ] Tidak ada production DNS/cutover pada Phase 4.

## 3. Phase 5 acceptance

- [ ] DNS `flexkas.flexbox.web.id` resolve ke VPS yang benar.
- [ ] Coolify domain binding benar pada web service.
- [ ] HTTPS certificate valid.
- [ ] HTTP redirect ke HTTPS.
- [ ] Same-origin `/api` route benar.
- [ ] Auth/session/CSRF lulus di browser nyata.
- [ ] Lima akun diaktifkan dengan aman.
- [ ] Role admin/viewer terverifikasi.
- [ ] Business features lulus smoke test.
- [ ] Recovery email diuji.
- [ ] Push diuji pada device test yang disetujui.
- [ ] PWA install/update berfungsi.
- [ ] Backup awal tersedia dan restore pernah diuji.
- [ ] Owner menyetujui fresh-start policy dan opening balance.
- [ ] Owner menyetujui production release.

## 4. Rollback rules

### Phase 3

- Jangan reset database development utama.
- Gunakan database test terpisah untuk destructive test.
- Jika migration schema gagal, rollback migration transaction sesuai runner.
- Jangan menghapus akun lokal.

### Phase 4

- Jangan menghapus project/resource/volume existing.
- Jika deploy staging gagal, rollback image/deployment ke commit sebelumnya.
- Jangan menggunakan `docker compose down -v`.
- Jangan menghapus PostgreSQL volume.

### Phase 5

Karena database baru tidak disinkronkan dengan Supabase:
- Supabase tidak otomatis berisi transaksi baru yang terjadi di VPS.
- Jika aplikasi kembali ke legacy Supabase, semua transaksi baru sejak cutover perlu diekspor/direkonsiliasi manual sebelum dipakai di sistem lama.
- Jangan mengarahkan traffic ke database lama dengan asumsi data baru akan tetap ada.
- Tetapkan satu source of truth.
- Simpan database baru dan backup sampai owner menyetujui cleanup.

## 5. Incident and recovery

Jika terjadi data mismatch, kehilangan koneksi DB, kebocoran secret, atau unauthorized access:

1. Hentikan mutating traffic jika risiko integritas sedang berlangsung.
2. Jangan langsung restart/prune volume.
3. Lindungi backup dan log yang relevan.
4. Identifikasi database dan waktu perubahan terakhir.
5. Rotasi credential jika terekspos.
6. Restore ke database terpisah terlebih dahulu.
7. Reconcile sebelum promote restore.
8. Owner menyetujui recovery.

## 6. Handover package

Agent harus menyerahkan:
- Repo commit SHA.
- Coolify project/environment/resource names.
- Domain/TLS state.
- Architecture diagram.
- Database engine/version/name dan runtime role (tanpa secrets).
- Backup schedule/retention/destination.
- Restore procedure yang telah diuji.
- Account activation procedure.
- Scheduler/push status.
- Healthcheck/log/monitoring access.
- Known limitations dan owner actions.
