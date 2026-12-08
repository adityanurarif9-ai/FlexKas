# Pre-Migration Backup Report

> **LEGACY ARCHIVE — historical reference only. Do not execute these Supabase data migration, deployment, or infrastructure instructions.**


Status: `PASS` for backup creation and checksum; restore rehearsal `BLOCKED`
Tanggal: 2026-12-08

## Target backup

| Field | Value |
|---|---|
| Database | `FlexKas` |
| Format | PostgreSQL custom (`pg_dump -Fc --no-owner --no-privileges`) |
| Location | private `.local-data/migration/backups/` (Git-ignored) |
| Size | 45,908 bytes |
| SHA-256 | `82dd4ac3bf1f54f516884e465999c8891998e6b78d9743abc1b170730f5a407d` |

No backup artifact is committed.

## Restore status

`BLOCKED`: runtime role cannot create/access a separate restore database. Owner/admin must create `"FlexKas_Restore_Rehearsal"`, grant/access it for `flexkas_app`, then explicitly run restore there. Main `FlexKas` must not be overwritten.

Validation command after owner creates a separate DB:

```powershell
npm run migration:restore-test -- --file="<private-backup.dump>" --target="<restore-DB-URL>"
```
