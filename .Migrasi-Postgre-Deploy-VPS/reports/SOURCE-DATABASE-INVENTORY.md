# SOURCE DATABASE INVENTORY — Phase 3

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Status: `BLOCKED`
Tanggal: 2026-12-08

Live Supabase access is not configured in `.env.local`; no source rows were queried or exported. Counts below are intentionally omitted. Do not treat repository migration files as live source evidence.

Expected application tables, pending `npm run migration:inspect` with owner-provided read credentials:

- `public.flex_members`
- `public.flex_profiles`
- `public.flex_wallet`
- `public.flex_push_subscriptions`
- `public.flex_reminder_deliveries`
- `public.flex_push_test_limits`
- `public.flex_transaction_events`
- `public.flex_transaction_deliveries`
- minimal identity projection from `auth.users`

Excluded by design: Supabase password hashes, access/refresh tokens, OTP/recovery tokens, managed Auth internals, `storage`, `realtime`, extension metadata.

Run after credentials are supplied:

```powershell
npm run migration:inspect
npm run migration:export
npm run migration:validate
```

Final export must run under source write freeze because current PostgREST path cannot make one cross-table repeatable-read snapshot.
