# Frontend/API Migration Matrix

Status: **BLOCKED** — production cutover not performed.

| Capability | Current | Standalone target | Status |
|---|---|---|---|
| Login | Supabase auth | `POST /api/auth/login`, HttpOnly cookie | NEEDS MANUAL ACTION |
| Session | Supabase bearer/session | `GET /api/auth/session` cookie | NEEDS MANUAL ACTION |
| Refresh | Supabase auto refresh | refresh cookie/session endpoint | NEEDS MANUAL ACTION |
| Logout | Supabase signOut | `POST /api/auth/logout` | NEEDS MANUAL ACTION |
| Wallet | Supabase RPC | `/api/wallet` | NEEDS MANUAL ACTION |
| Members | wallet snapshot | API profile/member contract | BLOCKED |
| Change password | Supabase auth | API password endpoint | BLOCKED |
| Recovery | Supabase token/hash flow | API recovery endpoints | BLOCKED |
| Push | API calls plus legacy auth | cookie-auth API | BLOCKED |
| Notification inbox | API | cookie-auth API | BLOCKED |
| Reminder | API | cookie-auth API | BLOCKED |
| Transaction notice | API | cookie-auth API | BLOCKED |

Dependency audit: `src/cloud.js` and `src/recovery-page.js` still import `@supabase/supabase-js`; do not remove before standalone replacements pass integration tests. `src/push-client.js` and notification callers depend on `apiRequest`.

Security: migrate bearer to HttpOnly cookie, retain explicit Origin allowlist, Secure in production, SameSite=Lax, no token in service-worker cache, hash and single-use recovery tokens. Browser and production tests: NOT RUN.
