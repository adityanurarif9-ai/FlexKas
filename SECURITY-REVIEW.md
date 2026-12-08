# Security Review

Status: **BLOCKED**

PASS: secrets excluded by `.gitignore`; service-role key not bundled intentionally; API hides 5xx details; recovery debug links disabled by default; production cookies set Secure; origin allowlist exists; DB has statement timeout and bounded pool.

NEEDS MANUAL ACTION: complete cookie-only frontend migration; verify CSRF behavior on every state-changing route; add strict rate limits at reverse proxy/API; create least-privilege runtime DB role; verify logs contain no tokens, cookies, passwords, or recovery links; run dependency audit; run browser/service-worker cache review.

NOT RUN: live deployment, external scan, real migration, restore rehearsal, production cutover.
