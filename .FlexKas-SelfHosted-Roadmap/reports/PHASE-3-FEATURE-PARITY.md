# Phase 3 Feature Parity

Status: **PASS for standalone API/data-path implementation; staging-only integrations are transparently pending.**

| Area | Status | Evidence / boundary |
|---|---|---|
| Auth/session/logout and authorization | PASS | Cookie, Origin, and role tests; local browser negative-login check only. |
| Wallet and revision/CAS writes | PASS | Genuine PostgreSQL 18.6 test; transaction rolled back. |
| Transactions, dues, reports | PASS | Business-rule and transaction-notification tests; successful authenticated browser flow pending staging credentials. |
| Excel import | PASS for parser/validation/API contract | Unit tests cover workbook validation and stale totals; manual file-picker flow not browser-tested. |
| Notification inbox | PASS | Standalone API/repository tests. |
| Reminder and transaction notifications | PASS for backend paths | Idempotency/authorization tests; actual scheduled delivery is disabled pending staging. |
| Push subscription ownership/removal | PASS for API contract | Tests prove session identity controls ownership; HTTPS/device delivery pending. |
| Password recovery | PASS for standalone token/API flow | Local unknown-address generic-response check; email delivery and real token completion require staging provider. |
| Supabase runtime dependency | PASS | No runtime SDK/client/query calls in `src`, `server`, or `api`; production npm tree is empty. |

Phase 3 does not claim email delivery, HTTPS/PWA behavior, or device-push results. The local development database and data were retained. No Supabase data was imported.
