# Phase 3 Owner Actions

Status: **NEEDS OWNER ACTION**

1. Configure `RECOVERY_DELIVERY_URL` for real recovery email delivery, then test token delivery and expiry.
2. Provide approved browser/staging HTTPS environment for E2E and service-worker cache checks.
3. Provide approved test device for Web Push subscribe, send, unsubscribe, and expired-subscription cleanup.
4. Review and approve fresh-start PostgreSQL policy. Historical Supabase wallet/transactions remain in Supabase and were not copied.
5. Confirm opening balance separately. Current implementation does not invent or import opening balance.
6. Activate five accounts using safe owner/bootstrap flow. Do not use legacy `setup:accounts` without reviewing its overwrite behavior.

Phase 4/5 intentionally untouched.
