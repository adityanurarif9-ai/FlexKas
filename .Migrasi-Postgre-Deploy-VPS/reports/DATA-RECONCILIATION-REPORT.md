# Data Reconciliation Report — Phase 3

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Status: `BLOCKED`
Tanggal: 2026-12-08

Reconciliation code exists (`npm run migration:reconcile`) and compares, without printing secrets/non-essential nominal values in committed docs:

- table counts and wallet revision
- fixed members/admin
- opening balance, income, expense, closing balance (independent BigInt recomputation)
- income/expense counts and duplicate transaction IDs
- min/max dates, month/year/category aggregate counts
- dues allocation counts, installment, paid-in-full, partial, overpaid signals
- reminder/delivery/event statuses, event kinds, subscription count per member
- wallet validation problems (duplicate IDs, invalid allocations, negative closing)

## Current result

| Area | Status |
|---|---|
| Source export | `BLOCKED` — credentials absent |
| Target import | `BLOCKED` — no source artifact; rehearsal database unavailable |
| Members/accounts | `NOT RUN` on real source |
| Wallet/financial totals | `NOT RUN` on real source |
| Dues | `NOT RUN` on real source |
| Notifications | `NOT RUN` on real source |
| Synthetic pipeline | `PASS` in `tests/migration-pipeline.mjs` |

Phase 3 must not be marked PASS from synthetic evidence.
