# 10 — Migration Matrix & Acceptance Criteria

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Gunakan matriks ini sebagai release checklist. Simpan bukti test/log internal tanpa secret atau data keuangan pribadi.

## 1. Platform dan arsitektur

| ID | Area | Kriteria | Bukti |
|---|---|---|---|
| A-01 | Frontend | Vite build berhasil tanpa Supabase env | Build log |
| A-02 | API | Node service start dan graceful shutdown | Integration test |
| A-03 | Database | PostgreSQL 18 connection/pool stabil | DB test |
| A-04 | Deployment | `/api` proxy menuju API | Staging smoke test |
| A-05 | PWA | Manifest/service worker/install tetap berfungsi | Browser test |

## 2. Identity dan access

| ID | Area | Kriteria | Expected |
|---|---|---|---|
| I-01 | Accounts | Lima anggota terdaftar satu kali | 5 unique member mappings |
| I-02 | Admin | Fakhri login | admin |
| I-03 | Viewer | Adit login | viewer |
| I-04 | Viewer | Rainer login | viewer |
| I-05 | Viewer | Kiandra login | viewer |
| I-06 | Viewer | Bima login | viewer |
| I-07 | Auth | Password salah | generic auth failure, no data leak |
| I-08 | Session | Refresh token rotation | old token invalid after rotation |
| I-09 | Session | Logout/revoke | revoked session ditolak |
| I-10 | Security | Viewer memanggil wallet mutation langsung | 403 |
| I-11 | Security | Client mengirim `role=admin` | ignored/rejected |
| I-12 | Security | Public signup | unavailable/disabled |

## 3. Wallet dan transaksi

| ID | Area | Kriteria | Expected |
|---|---|---|---|
| W-01 | Read | Snapshot loads | state/profile/revision valid |
| W-02 | Write | Fakhri save valid state | revision +1 |
| W-03 | Concurrency | Stale revision | 409, no lost update |
| W-04 | Authorization | Viewer save | 403 |
| W-05 | Validation | Malformed schema | 400/422 |
| W-06 | Validation | Duplicate transaction IDs | reject |
| W-07 | Finance | Expense menyebabkan saldo negatif | reject |
| W-08 | Finance | Income/expense valid | aggregate tepat |
| W-09 | Event | New transaction | event atomik dengan wallet save |
| W-10 | Idempotency | Request diulang | tidak ada duplikasi tak disengaja |

## 4. Iuran dan laporan

| ID | Area | Kriteria | Expected |
|---|---|---|---|
| D-01 | Dues | Weekly period | mapping year/week benar |
| D-02 | Dues | Installment | akumulasi periode sama |
| D-03 | Dues | Advance payment | masuk periode terpilih |
| D-04 | Dues | Overpayment | tidak otomatis pindah periode |
| D-05 | Dues | Year boundary | tahun/minggu benar |
| D-06 | Dues | Bulk/month payment | dipecah dan dihitung sekali |
| D-07 | Reports | Monthly cash flow | cocok dengan transaksi |
| D-08 | Reports | Annual report | opening/closing balance benar |
| D-09 | Import | Valid Excel | preview totals dan save cocok |
| D-10 | Import | Invalid/mismatch Excel | tidak ada partial write |
| D-11 | Recovery | Restore import backup | state pulih |

## 5. Notifikasi dan PWA

| ID | Area | Kriteria | Expected |
|---|---|---|---|
| N-01 | Inbox | Akun membaca inbox | user scope benar |
| N-02 | Inbox | Viewer membaca notifikasi | allowed |
| N-03 | Push | User subscribe perangkat sendiri | subscription terikat ke session user |
| N-04 | Push | User mengubah subscription orang lain | rejected |
| N-05 | Reminder | Admin mengirim reminder eligible | target/date/period benar |
| N-06 | Reminder | Claim berulang | satu durable reminder |
| N-07 | Push test | Cooldown | request dalam cooldown ditolak |
| N-08 | Transaction notice | New transaction | event dan delivery dicatat |
| N-09 | Push | Endpoint 404/410 | subscription expired dihapus |
| N-10 | Security | Arbitrary push endpoint | rejected, SSRF dicegah |
| N-11 | Cron | Secret salah | 401/403 |
| N-12 | PWA | Service worker update | tidak cache API/auth |
| N-13 | PWA | Offline shell | shell terbuka; data privat tetap butuh auth/network |

## 6. Data reconciliation

Bandingkan source dan target:

- Row count semua tabel yang dimigrasikan.
- Lima `member_key` dan tepat satu admin.
- User/profile mapping dan orphan count.
- Jumlah wallet row dan revision.
- JSONB shape, member count, transaction count, period count.
- Opening balance, total income, total expense, closing balance.
- Agregat per bulan/tahun/kategori/member/dues period.
- Duplicate transaction ID count.
- Event/delivery count per status.
- Push subscription count per account (tanpa endpoint/key mentah).
- Min/max transaction date.

Semua perbedaan harus nol atau dijelaskan dan disetujui owner. “Kelihatannya sama” bukan validasi.

## 7. Operations/release

| ID | Area | Kriteria |
|---|---|---|
| O-01 | DB | PostgreSQL tidak exposed public |
| O-02 | DB | Runtime role non-superuser |
| O-03 | Secrets | Tidak ada secret di Git/frontend bundle |
| O-04 | Backup | Backup terjadwal tersedia |
| O-05 | Restore | Full restore rehearsal berhasil |
| O-06 | Monitoring | DB/API/disk/memory/backup health terlihat |
| O-07 | TLS | HTTPS valid |
| O-08 | Rollback | Source-of-truth/rollback disetujui |
| O-09 | Cutover | Write freeze dan final export terdokumentasi |
| O-10 | Sign-off | Owner menyetujui deployment |

## 8. Final sign-off

- Phase 0 audit: `PASS / BLOCKED`
- Phase 1 local database: `PASS / BLOCKED`
- Phase 2 backend/auth: `PASS / BLOCKED`
- Phase 3 data migration: `PASS / BLOCKED`
- Phase 4 VPS infrastructure: `PASS / BLOCKED`
- Phase 5 deployment/cutover: `PASS / BLOCKED`
- Outstanding risks:
- Backup restore evidence:
- Reconciliation report:
- Owner approval/date:
