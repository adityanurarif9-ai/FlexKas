\set ON_ERROR_STOP on

-- This runs only when the dedicated PostgreSQL data volume is first initialized.
-- The bootstrap account is PostgreSQL's initialization superuser and is never
-- used by the API or migration job.
\getenv owner_password FLEXKAS_OWNER_PASSWORD
\getenv migrator_password FLEXKAS_MIGRATOR_PASSWORD
\getenv api_password FLEXKAS_API_PASSWORD
\getenv backup_password FLEXKAS_BACKUP_PASSWORD

SELECT format(
  'CREATE ROLE flexkas_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L',
  :'owner_password'
)\gexec
SELECT format(
  'CREATE ROLE flexkas_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L',
  :'migrator_password'
)\gexec
SELECT format(
  'CREATE ROLE flexkas_api LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L',
  :'api_password'
)\gexec
SELECT format(
  'CREATE ROLE flexkas_backup LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L',
  :'backup_password'
)\gexec

ALTER DATABASE flexkas OWNER TO flexkas_owner;
REVOKE ALL ON DATABASE flexkas FROM PUBLIC;
GRANT CONNECT ON DATABASE flexkas TO flexkas_owner, flexkas_migrator, flexkas_api, flexkas_backup;
GRANT flexkas_migrator TO flexkas_owner;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO flexkas_migrator;
GRANT USAGE ON SCHEMA public TO flexkas_api, flexkas_backup;

ALTER DEFAULT PRIVILEGES FOR ROLE flexkas_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO flexkas_api;
ALTER DEFAULT PRIVILEGES FOR ROLE flexkas_migrator IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO flexkas_api;
ALTER DEFAULT PRIVILEGES FOR ROLE flexkas_migrator IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE flexkas_migrator IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO flexkas_api;

GRANT pg_read_all_data TO flexkas_backup;
