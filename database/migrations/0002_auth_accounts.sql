-- Phase 2: standalone authentication support.
-- Adds a recovery e-mail mapping and a lookup index for login identifiers.

alter table public.app_users
  add column if not exists recovery_email text;

create unique index if not exists app_users_recovery_email_idx
  on public.app_users (lower(recovery_email))
  where recovery_email is not null;

alter table public.app_users
  add constraint app_users_recovery_email_lowercase
  check (recovery_email is null or recovery_email = lower(recovery_email));

alter table public.app_users
  add constraint app_users_recovery_email_gmail
  check (recovery_email is null or recovery_email ~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@gmail\.com$');