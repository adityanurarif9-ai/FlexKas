-- Phase 3: permanent Supabase -> standalone identity mapping.
-- One row per migrated source auth user. Importer (scripts/migration) is the
-- only writer; reconciliation reads it to prove UUID/member_key preservation.

create table if not exists public.migration_identity_map (
  source_user_id uuid primary key,
  target_user_id uuid not null unique references public.app_users(id) on delete cascade,
  member_key text not null unique references public.flex_members(member_key),
  mapping_status text not null default 'password_reset_required'
    check (mapping_status in (
      'password_reset_required',
      'existing_local_preserved',
      'active_existing',
      'disabled'
    )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
