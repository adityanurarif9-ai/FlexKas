# API ENDPOINT INVENTORY (current) + TARGET CONTRACT

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


## 1. Endpoint Vercel saat ini

| Method | Path | File | Auth | Body | Sukses | Error |
|---|---|---|---|---|---|---|
| GET | `/api/notifications` | `api/notifications.js` | Bearer Supabase access_token (`authenticatedProfile`) | — | 200 inbox JSON | 401/403/405/500 |
| POST | `/api/push-test` | `api/push-test.js` | Bearer + admin fakhri | `{memberKey?}` | 200 `{sent,failed,inbox,memberKey,deviceRegistered}` | 400/403/405/429 |
| POST | `/api/reminders` | `api/reminders.js` | Bearer + admin fakhri | `{memberKey?,periodId?}` | 200 `{eligible,notified,devices,skipped,failed,withoutDevice}` | 400/403/405/409 |
| GET | `/api/reminders` | `api/reminders.js` | `Authorization: Bearer <CRON_SECRET>` (constant-time) | — | 200 (reminders + transaction notices) | 401/405 |
| POST | `/api/transaction-notifications` | `api/transaction-notifications.js` | Bearer + admin fakhri | — | 200 `{sent,failed}` | 401/403/405 |

Cron: `vercel.json` → GET `/api/reminders`, `0 11 * * *` (18:00 Asia/Jakarta).

## 2. Caller frontend

| Endpoint | Pemanggil |
|---|---|
| GET `/api/notifications` | `src/main.js:1348` (`refreshNotifications`) |
| POST `/api/push-test` | `src/push-client.js:107-108` (`testPush`) |
| POST `/api/reminders` | `src/push-client.js:109-113` (`sendReminders`) |
| POST `/api/transaction-notifications` | `src/main.js:147` (setelah `save`) |

`apiRequest` (`src/cloud.js:73-97`) menempel `Authorization: Bearer <supabase access_token>`.

## 3. Auth & data call yang berjalan tanpa `/api` (langsung ke Supabase)

| Aksi | Lokasi | Target baru |
|---|---|---|
| Login | `src/cloud.js:33-41` | `POST /api/auth/login` |
| Restore/observe session | `src/main.js:1096,1105` | `GET /api/auth/me`, `POST /api/auth/refresh` |
| Logout | `src/main.js:1143` | `POST /api/auth/logout` |
| Snapshot | `src/cloud.js:42-52` | `GET /api/wallet` |
| Save | `src/cloud.js:53-60` | `PUT /api/wallet` |
| Ganti password | `src/cloud.js:61-72` | `POST /api/auth/change-password` |
| Push upsert/delete | `src/push-client.js:70-101` | `POST`/`DELETE /api/push/subscriptions` |
| Recovery request/verify/complete | `src/recovery.js` | `POST /api/auth/recovery/{request,verify,complete}` |

## 4. Target API contract (Phase 2)

```http
POST   /api/auth/login                      # {login,password} → session cookie
POST   /api/auth/refresh                    # rotate refresh token
POST   /api/auth/logout                     # revoke session
GET    /api/auth/me                         # profil + role
POST   /api/auth/change-password            # {current,password,confirmation}
POST   /api/auth/recovery/request           # {login} → selalu 200 generik
POST   /api/auth/recovery/verify            # {token} → sesi recovery / set-password token
POST   /api/auth/recovery/complete          # {token,password,confirmation}

GET    /api/wallet                          # {state,revision,updated_at,profile}
PUT    /api/wallet                          # {state,expected_revision} → 200 | 409
GET    /api/members

GET    /api/notifications
POST   /api/push/subscriptions              # {endpoint,p256dh,auth}
DELETE /api/push/subscriptions              # milik sendiri (endpoint di body/param)

POST   /api/reminders/send                  # admin
POST   /api/reminders/test                  # admin
POST   /api/transaction-notifications/process  # admin/manual
POST   /api/internal/jobs/reminders         # scheduler secret

GET    /api/health/live
GET    /api/health/ready
```

Catatan kompatibilitas:
- Endpoint lama `/api/notifications`, `/api/push-test`, `/api/reminders`, `/api/transaction-notifications` dipertahankan sebagai alias sampai frontend sepenuhnya pindah, sesuai aturan "jangan hapus endpoint lama sebelum pengganti teruji". Implementasi: route Express baru + alias.
- `api/*.js` tetap ada sampai Phase 3 (legacy). Tidak diandalkan sebagai backend baru.
- Vite dev server tidak menjalankan `api/*.js`; backend Express harus berjalan sendiri (dev proxy `/api` → `http://127.0.0.1:<port>`).
