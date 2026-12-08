# Frontend/API Integration Matrix

Status reflects source code after Phase 3 standalone integration.

| Capability | Frontend contract | Backend route | Data source | Status |
|---|---|---|---|---|
| Login/session refresh/logout | Cookie credentials; refresh endpoint available | `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`, `/api/auth/me` | PostgreSQL sessions/users | Implemented |
| Wallet and transactions | Snapshot read/write with expected revision | `GET/PUT /api/wallet` | PostgreSQL wallet and trigger | Implemented |
| Members and roles | Profile from wallet snapshot | `/api/wallet`; optional `/api/members` | PostgreSQL | Implemented |
| Dues and reports | Calculated from server snapshot | `/api/wallet` | PostgreSQL wallet JSONB | Implemented |
| Excel import | Browser parses workbook then saves snapshot | `PUT /api/wallet` | PostgreSQL wallet | Implemented |
| Change password | Cookie-authenticated request | `POST /api/auth/change-password` | PostgreSQL Argon2id account/session tables | Implemented |
| Password recovery | One-time token endpoints | `/api/auth/recovery/*` | PostgreSQL hashed recovery tokens | Implemented; email delivery needs staging config |
| Inbox | Authenticated account-scoped fetch | `GET /api/notifications` | PostgreSQL reminder/event history | Implemented |
| Push registration/removal | Session cookie; endpoint and keys only | `POST/DELETE /api/push/subscriptions` | PostgreSQL subscriptions | Implemented; real device requires HTTPS/VAPID |
| Test/normal reminder | Admin session | `/api/reminders/test`, `/api/reminders/send` | PostgreSQL claims/history | Implemented; delivery requires VAPID |
| Transaction push delivery | Admin session or protected scheduler | `/api/transaction-notifications/process`, `/api/internal/jobs/reminders` | PostgreSQL events/delivery claims | Implemented; scheduling is staging/operations validation |

No active frontend or Express runtime imports Supabase SDK or calls Supabase `.from()` / `.rpc()`. Historical Supabase schema and data-migration material is excluded from runtime. Do not run the archived Supabase export/import scripts.

## Verification boundaries

- Unit/API tests use isolated fakes and rollback-safe fixtures.
- `npm test`: 55 pass, 0 fail, 1 PostgreSQL test skipped because the default command does not load `.env.local`.
- `npm run test:db`: 1 pass against local PostgreSQL 18.6; wallet writes are inside a rolled-back test transaction.
- `npm run build`: pass.
- Browser check on local Vite + Express: login failure remained generic; health route returned database `FlexKas` / PostgreSQL `18.6`; recovery request for an unregistered test address returned the generic response.
- Delivery to real recovery email and push devices requires staging configuration, HTTPS, VAPID keys, and recipient permission.
- This matrix does not authorize or record a VPS deployment or production cutover.
