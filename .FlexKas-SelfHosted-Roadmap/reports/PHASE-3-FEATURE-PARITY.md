# Phase 3 Feature Parity

Status: **NOT VERIFIED**

| Area | Status | Evidence / blocker |
|---|---|---|
| Auth/session/logout | PASS in automated tests | Cookie session tests pass |
| Viewer/admin authorization | PASS in automated tests | API authorization tests pass |
| Wallet CAS/revision | PASS in PostgreSQL test | `npm run test:db` |
| Dues/business rules | PASS in automated tests | Unit/integration suite passes |
| Notifications/inbox | PASS in automated tests | Notification suite passes |
| Push mock/idempotency | PASS in automated tests | Push tests pass |
| Recovery token flow | PASS in automated tests | Delivery remains unavailable |
| Recovery email delivery | NEEDS OWNER ACTION | Configure `RECOVERY_DELIVERY_URL` |
| Browser/E2E | NEEDS OWNER ACTION | Browser environment not available |
| Real device push | NEEDS OWNER ACTION | Approved test device required |
| PWA HTTPS behavior | NEEDS OWNER ACTION | Staging belongs to Phase 4/5 |
| Excel import/report UI | NOT VERIFIED | Requires browser/manual QA |

Fresh-start policy remains active. Supabase historical data is not migrated.
