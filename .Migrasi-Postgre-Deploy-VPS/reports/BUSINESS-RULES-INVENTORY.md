# BUSINESS RULES INVENTORY

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Aturan bisnis yang tidak boleh berubah selama migrasi. Referensi file/baris pada commit `8256765`.

## 1. Anggota & akses
- Lima anggota tetap: `adit`(Adit/Leader), `rainer`(Rainer/Wakil Leader), `kiandra`(Kiandra/Keamanan), `bima`(Bima/Kreatif), `fakhri`(Fakhri/Bendahara).
- Fakhri satu-satunya admin; empat lain viewer. Sumber: `supabase/001_team_accounts.sql:9`, `src/account-policy.js:15-17` (`canManage`).
- Tidak ada self-registration. Role tidak boleh dari request body/`user_metadata`.
- Login alias: `<nama>@flexboxstudio.site` atau Gmail terhubung. `src/account-policy.js:3-14`.

## 2. Kas & transaksi
- State singleton JSONB (`flex_wallet.state`). Snapshot = `{state,revision,updated_at,profile}`.
- Save admin-only + `expected_revision` CAS (errcode 40001 → 409). `supabase/001:72-100`.
- Validasi: 5 anggota, id unik, tipe income/expense, amount>0, kategori, tanggal, alokasi iuran ke member+periode valid, saldo akhir ≥ 0, batas ukuran/ jumlah.
- `importSummary` dibuang saat save; `demo=false,teamRosterVersion=1` dipaksa. `src/main.js:143`.
- Setiap transaksi baru → `flex_transaction_events` dalam transaksi atomik (trigger). `supabase/migrations/...:20-34`. Edit/hapus tidak membuat event baru; tidak backfill event lama.

## 3. Iuran
- Frekuensi `weekly`; `weeklyDues` target per minggu; periode `YYYY-Www` (`duesPeriods`).
- Bayar sekaligus (batch): tiap minggu kurang bayar dibuat 1 record income Iuran. `src/dues-payment.js:43-81`.
- Paket bulanan = Friday pada bulan kalender (4–5 minggu). `src/dues-payment.js:4-9`.
- Cicilan: pembayaran sebagian diakumulasi per periode; sisa = target − paid (≥0). `src/account-policy.js:34-58`, `src/cash-import.js:29-41`.
- Lebih bayar tidak otomatis pindah periode (surplus tetap di minggu tsb). Test `payments-reports.mjs`.
- `paidForMember` = Σ income Iuran per member+periode (weekly) / per `duesMonth` (monthly).
- Transisi tahun: periode 2026 W1–W10 dan 2027 W1–W53. `src/team.js:15-51`, `001:33-44`.

## 4. Laporan
- Bulanan: saldo awal = opening + Δ sebelum bulan; 12 baris bulan. `src/annual-report.js`.
- Tahunan: opening/closing carry antar tahun, income/expense/net, per member target/paid/credited/remaining/extra.
- CSV & print dari `src/annual-view.js`.
- Kategori transaksi bebas (contoh: Proyek, Operasional, Peralatan, Konsumsi, Iuran, Lainnya).

## 5. Impor Excel
- Parse workbook `Kas Tim` + `Catatan Pembayaran` dari XLSX (fflate + DOMParser). `src/cash-import.js:51-283`.
- Wajib cocok total: `Kas Tim!D20` income, `H20` expense, `D21` saldo, `H11:H15` per anggota. Batal jika tidak cocok.
- Tolak: format tak dikenal, tanggal invalid/di luar jadwal, nominal bukan integer positif, anggota tak ditemukan, saldo akhir negatif.
- Preview + backup + atomic commit melalui `save()` (full state replace).

## 6. Akun
- 5 akun; login alias; ganti password butuh verifikasi password lama (`src/cloud.js:61-72`).
- Recovery Gmail: `resetPasswordForEmail` + token dari URL hash; token sekali pakai; redirect tetap `https://kas.flexboxstudio.site/reset-password.html` (`src/recovery.js`).
- Admin/viewer session; logout membersihkan session + unsubscribe push perangkat.

## 7. Notifikasi
- Inbox tersedia walau push tidak diizinkan. `src/notification-policy.js`, `server/notifications.js:39-77`.
- Jenis: `dues` (pengingat iuran), `income`/`expense` (transaction notice), `test`.
- Pengingat biasa hanya untuk viewer (bukan fakhri) yang belum lunas; target per akun+periode; minggu future ditolak (409). `src/account-policy.js:60-76`, `server/push.js:133-157`.
- Idempotency: `flex_claim_reminder` (unique user+periode+hari Jakarta; stale >15 menit recoverable). `001:132-140`.
- `flex_claim_push_test` cooldown 60 detik. `001:141-146`.
- Transaction notice: `flex_claim_transaction_notice` (sending>1 menit recoverable). `migrations:46-57`.
- Cleanup subscription expired saat provider 404/410. `server/push.js:110-111`.
- Push endpoint allowlist (FCM/Mozilla/Apple/Windows) & cegah SSRF. `server/push.js:48-66`; test `accounts.mjs:73-80`.
- Alarm saat app terbuka (viewer, ≤12 detik, hanya interaksi). `src/reminder-alarm.js`, `src/alarm-audio.js`.
- Deduplication read/announced per akun di localStorage. `src/notification-store.js`.
- Timezone bisnis `Asia/Jakarta` (`jakartaDate`). `src/account-policy.js:18-27`.

## 8. PWA
- Manifest `public/manifest.webmanifest`, ikon 180/192/512.
- Service worker: `public/sw-push.js` (push/notificationclick/clear-paid) + `dist/sw.js` (offline shell, cache-hash). `scripts/build-sw.mjs`.
- Tidak men-cache `/reset-password.html`; navigasi fallback ke `/index.html`.
- Install prompt & kebijakan. `src/install-experience.js`, `src/install-policy.js`.

## 9. Tampilan/UX yang tak boleh rusak
- Loading state, pesan error informatif (`authMessage`), restore session, logout bersih, save tanpa kehilangan data, viewer read-only, PWA jalan.

## 10. Skenario test parity (target Phase 3)
Kas (CRUD, validasi saldo, snapshot/save, conflict) · Iuran (mingguan, cicilan, sekaligus, di muka, lebih bayar, rekap, tahun) · Laporan (bulanan, tahunan, saldo awal/akhir, kategori, CSV, print) · Impor Excel (parse, preview, validasi, backup, restore, tolak invalid) · Akun (5, login, change password, recovery, admin/viewer, session) · Notifikasi (inbox, read/unread, transaction notice, reminder, subscribe, test push, alarm, dedup) · PWA (install, manifest, ikon, SW, update cache, offline shell).
