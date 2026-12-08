# Restore Rehearsal Report

Status: **BLOCKED**

`verify-restore.mjs` currently verifies file access, byte size, and SHA-256, then stops. No `pg_restore` run occurred. Empty isolated PostgreSQL 18 target, database identity validation, schema validation, record validation, reconciliation, RPO, and RTO remain **NOT RUN**.

Manual action: provide separate empty restore database URL and verified `pg_restore` binary. Never use `FlexKas` production database.
