# FlexKas Phase 3 migration tooling

> **LEGACY ARCHIVE — DO NOT EXECUTE.** FlexKas Phase 3 has moved to the standalone PostgreSQL architecture. These Supabase export/import/reconciliation steps are historical only and are not part of setup, deployment, or runtime operations. Do not provide Supabase credentials or run these commands.

Status awal: `BLOCKED` untuk source export sampai owner menyediakan credential Supabase migration. Tool tidak mengubah Supabase.

## Env lokal

Tambahkan ke `.env.local` tanpa commit:

```dotenv
MIGRATION_SOURCE_SUPABASE_URL=
MIGRATION_SOURCE_SUPABASE_SERVICE_ROLE_KEY=
MIGRATION_EXPORT_DIR=.local-data/migration/export
```

Service-role key hanya dibaca untuk SELECT PostgREST dan `auth.admin.listUsers`; script tidak memanggil INSERT/UPDATE/DELETE. Auth export hanya `id`, `email`, status confirmation/disabled; tidak password hash, token, OTP, atau metadata.

## Run order

```powershell
npm run migration:inspect
npm run migration:export
npm run migration:validate
npm run migration:import:dry
npm run migration:reconcile
```

`export-source.mjs` memakai query per tabel. Karena PostgREST tidak memberi satu snapshot lintas query, manifest menulis `snapshotConsistent:false`. Final export wajib dilakukan saat source write-freeze aktif. Jangan menyatakan final migration aman sebelum manifest true atau freeze terbukti.

Import default dry-run. `npm run migration:import -- --apply` hanya boleh ke DB rehearsal/target yang sudah dibackup dan disetujui. Import tidak drop/truncate, tidak overwrite hash password lokal, dan abort jika wallet target divergen.

## Rehearsal database

Role runtime `flexkas_app` tidak punya `CREATEDB`; owner/admin harus membuat database terpisah dan mengizinkan role melalui pg_hba. Jangan menjalankan `DROP`, `TRUNCATE`, atau restore overwrite.

As superuser on the `postgres` maintenance database:

```sql
CREATE DATABASE "FlexKas_Migration_Rehearsal" OWNER flexkas_app TEMPLATE template0;
CREATE DATABASE "FlexKas_Restore_Rehearsal" OWNER flexkas_app TEMPLATE template0;
```

Add explicit host rules for those database names with the same SCRAM authentication as `FlexKas`, reload PostgreSQL, then verify as `flexkas_app` before setting any target URL.

Setelah owner membuat DB, arahkan `MIGRATION_TARGET_DATABASE_URL`/`DATABASE_URL` ke DB rehearsal pada shell terpisah. Backup utama tetap tidak disentuh.

## Artifacts

Export, backup, dan detail nominal tetap di `.local-data/` atau lokasi privat terenkripsi. `.gitignore` sudah mengecualikan `.local-data/`, `.env*`, `*.xlsx`, dan `*.log`.
