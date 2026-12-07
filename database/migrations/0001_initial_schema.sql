-- FlexKas standalone PostgreSQL schema.
-- The migration runner wraps this file in a transaction.
-- No extensions, roles, RLS, auth schema, or Supabase objects are assumed.

create table if not exists public.flex_members (
  member_key text primary key check (member_key in ('adit', 'rainer', 'kiandra', 'bima', 'fakhri')),
  display_name text not null check (length(display_name) between 1 and 100),
  login_email text not null unique check (length(login_email) between 3 and 254),
  display_role text not null check (length(display_role) between 1 and 100),
  access_role text not null check (access_role in ('admin', 'viewer')),
  constraint flex_fixed_admin check (
    (member_key = 'fakhri' and access_role = 'admin')
    or (member_key <> 'fakhri' and access_role = 'viewer')
  )
);

insert into public.flex_members(member_key, display_name, login_email, display_role, access_role)
values
  ('adit', 'Adit', 'adit@flexboxstudio.site', 'Leader', 'viewer'),
  ('rainer', 'Rainer', 'rainer@flexboxstudio.site', 'Wakil Leader', 'viewer'),
  ('kiandra', 'Kiandra', 'kiandra@flexboxstudio.site', 'Keamanan', 'viewer'),
  ('bima', 'Bima', 'bima@flexboxstudio.site', 'Kreatif', 'viewer'),
  ('fakhri', 'Fakhri', 'fakhri@flexboxstudio.site', 'Bendahara', 'admin')
on conflict (member_key) do update set
  display_name = excluded.display_name,
  login_email = excluded.login_email,
  display_role = excluded.display_role,
  access_role = excluded.access_role;

-- Standalone login identity. Passwords are Argon2id hashes created by the backend.
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  member_key text not null unique references public.flex_members(member_key),
  login_identifier text not null unique
    check (length(login_identifier) between 3 and 254 and login_identifier = lower(login_identifier)),
  password_hash text check (password_hash is null or length(password_hash) >= 20),
  password_reset_required boolean not null default true,
  status text not null default 'password_reset_required'
    check (status in ('password_reset_required', 'active', 'disabled', 'locked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz
);

create table if not exists public.app_refresh_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  token_hash text not null unique check (length(token_hash) >= 32),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  replaced_by_id uuid references public.app_refresh_sessions(id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  check (expires_at > created_at)
);
create index if not exists app_refresh_sessions_user_expires_idx
  on public.app_refresh_sessions(user_id, expires_at desc);

create table if not exists public.app_password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  token_hash text not null unique check (length(token_hash) >= 32),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create index if not exists app_password_reset_tokens_user_expires_idx
  on public.app_password_reset_tokens(user_id, expires_at desc);

create table if not exists public.audit_events (
  id bigint generated always as identity primary key,
  user_id uuid references public.app_users(id) on delete set null,
  event_type text not null check (length(event_type) between 1 and 100),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists audit_events_created_idx on public.audit_events(created_at desc);
create index if not exists audit_events_user_created_idx on public.audit_events(user_id, created_at desc);

create table if not exists public.flex_wallet (
  singleton boolean primary key default true check (singleton),
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  revision bigint not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.app_users(id)
);

with periods as (
  select 2026 as year, n as week,
         date '2026-10-23' + (n - 1) * 7 as start_date,
         least(date '2026-10-23' + (n - 1) * 7 + 6, date '2026-12-31') as end_date
  from generate_series(1, 10) n
  union all
  select 2027, n,
         date '2027-01-01' + (n - 1) * 7,
         least(date '2027-01-01' + (n - 1) * 7 + 6, date '2027-12-31')
  from generate_series(1, 53) n
), p as (
  select jsonb_agg(
           jsonb_build_object(
             'id', year || '-W' || lpad(week::text, 2, '0'),
             'year', year,
             'week', week,
             'start', start_date::text,
             'end', end_date::text
           ) order by start_date
         ) as value
  from periods
), m as (
  select jsonb_agg(
           jsonb_build_object(
             'id', 'flexbox-' || member_key,
             'name', display_name,
             'role', display_role
           ) order by case member_key
             when 'adit' then 1 when 'rainer' then 2 when 'kiandra' then 3
             when 'bima' then 4 else 5 end
         ) as value
  from public.flex_members
)
insert into public.flex_wallet(singleton, state)
select true, jsonb_build_object(
  'demo', false,
  'teamRosterVersion', 1,
  'monthlyDues', 5000,
  'weeklyDues', 5000,
  'duesFrequency', 'weekly',
  'openingBalance', 0,
  'duesPeriods', p.value,
  'selectedDuesPeriod', '2026-W01',
  'members', m.value,
  'transactions', '[]'::jsonb
) from p, m
on conflict (singleton) do nothing;

create table if not exists public.flex_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  endpoint text not null unique check (
    length(endpoint) < 2048
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-zA-Z0-9.-]+\.push\.apple\.com|[a-zA-Z0-9-]+\.notify\.windows\.com)/'
  ),
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth text not null check (length(auth) between 16 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists flex_push_subscriptions_user_idx
  on public.flex_push_subscriptions(user_id, created_at desc);

create table if not exists public.flex_reminder_deliveries (
  user_id uuid not null references public.app_users(id) on delete cascade,
  period_id text not null,
  day_jakarta date not null,
  status text not null check (status in ('processing', 'sent', 'failed')),
  updated_at timestamptz not null default now(),
  primary key (user_id, period_id, day_jakarta)
);

create table if not exists public.flex_push_test_limits (
  user_id uuid primary key references public.app_users(id) on delete cascade,
  last_test_at timestamptz not null
);

create table if not exists public.flex_transaction_events (
  id uuid primary key default gen_random_uuid(),
  wallet_revision bigint not null,
  kind text not null check (kind in ('income', 'expense')),
  transaction_ids text[] not null,
  created_at timestamptz not null default now(),
  unique (wallet_revision, kind)
);
create index if not exists flex_transaction_events_recent
  on public.flex_transaction_events(created_at desc);

create table if not exists public.flex_transaction_deliveries (
  event_id uuid not null references public.flex_transaction_events(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  status text not null check (status in ('sending', 'sent', 'failed')),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists flex_transaction_deliveries_user_idx
  on public.flex_transaction_deliveries(user_id, updated_at desc);

create or replace function public.get_flex_wallet_snapshot(p_actor_user_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  account jsonb;
  wallet jsonb;
begin
  select jsonb_build_object(
           'user_id', u.id,
           'member_key', m.member_key,
           'display_name', m.display_name,
           'display_role', m.display_role,
           'access_role', m.access_role,
           'login_email', u.login_identifier
         )
    into account
  from public.app_users u
  join public.flex_members m using (member_key)
  where u.id = p_actor_user_id
    and u.status in ('active', 'password_reset_required');

  if account is null then
    raise exception 'Akun belum diizinkan untuk FlexKas' using errcode = '42501';
  end if;

  select jsonb_build_object('state', state, 'revision', revision, 'updated_at', updated_at)
    into wallet
  from public.flex_wallet
  where singleton;

  return wallet || jsonb_build_object('profile', account);
end;
$$;

create or replace function public.save_flex_wallet(
  p_actor_user_id uuid,
  p_state jsonb,
  p_expected_revision bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  current_revision bigint;
  item jsonb;
  total numeric;
  member_ids text[];
  names text[];
  period_ids text[];
begin
  if not exists (
    select 1
    from public.app_users u
    join public.flex_members m using (member_key)
    where u.id = p_actor_user_id
      and u.status = 'active'
      and m.member_key = 'fakhri'
      and m.access_role = 'admin'
  ) then
    raise exception 'Hanya Fakhri sebagai admin yang dapat mengubah kas' using errcode = '42501';
  end if;

  select revision into current_revision
  from public.flex_wallet
  where singleton
  for update;

  if current_revision is distinct from p_expected_revision then
    raise exception 'Kas sudah berubah. Muat ulang sebelum menyimpan.' using errcode = '40001';
  end if;

  if p_state is null
     or jsonb_typeof(p_state) <> 'object'
     or octet_length(p_state::text) > 2000000
     or jsonb_typeof(p_state->'members') is distinct from 'array'
     or jsonb_typeof(p_state->'transactions') is distinct from 'array'
     or jsonb_typeof(p_state->'duesPeriods') is distinct from 'array' then
    raise exception 'Format kas tidak valid';
  end if;

  if jsonb_array_length(p_state->'members') <> 5
     or jsonb_array_length(p_state->'transactions') > 20000
     or jsonb_array_length(p_state->'duesPeriods') not between 1 and 1000 then
    raise exception 'Jumlah data kas tidak valid';
  end if;

  select array_agg(value->>'id'),
         array_agg(lower(trim(value->>'name')) order by lower(trim(value->>'name')))
    into member_ids, names
  from jsonb_array_elements(p_state->'members');

  if names is distinct from array['adit', 'bima', 'fakhri', 'kiandra', 'rainer']
     or (select count(distinct x) from unnest(member_ids) x) <> 5
     or exists (select 1 from unnest(member_ids) x where coalesce(x, '') !~ '^[A-Za-z0-9_-]{1,100}$') then
    raise exception 'Anggota harus sesuai lima akun Flexbox';
  end if;

  if (p_state->>'duesFrequency') is distinct from 'weekly'
     or coalesce(p_state->>'weeklyDues', '') !~ '^[0-9]+$'
     or (p_state->>'weeklyDues')::numeric not between 1 and 1000000000
     or coalesce(p_state->>'openingBalance', '0') !~ '^[0-9]+$' then
    raise exception 'Nominal iuran atau saldo awal tidak valid';
  end if;

  total := coalesce((p_state->>'openingBalance')::numeric, 0);
  if total > 100000000000 then
    raise exception 'Saldo awal terlalu besar';
  end if;

  select array_agg(value->>'id') into period_ids
  from jsonb_array_elements(p_state->'duesPeriods');

  if (select count(distinct x) from unnest(period_ids) x) <> cardinality(period_ids) then
    raise exception 'Periode iuran berulang';
  end if;

  for item in select value from jsonb_array_elements(p_state->'duesPeriods') loop
    if coalesce(item->>'year', '') !~ '^[0-9]{4}$'
       or coalesce(item->>'week', '') !~ '^[0-9]{1,2}$'
       or (item->>'week')::int not between 1 and 53
       or (item->>'id') is distinct from ((item->>'year') || '-W' || lpad(item->>'week', 2, '0'))
       or coalesce(item->>'id', '') !~ '^[0-9]{4}-W[0-9]{2}$'
       or coalesce(item->>'start', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or coalesce(item->>'end', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or (item->>'start')::date > (item->>'end')::date then
      raise exception 'Periode iuran tidak valid';
    end if;
  end loop;

  if (select count(distinct value->>'id') from jsonb_array_elements(p_state->'transactions'))
       <> jsonb_array_length(p_state->'transactions') then
    raise exception 'ID transaksi berulang';
  end if;

  for item in select value from jsonb_array_elements(p_state->'transactions') loop
    if coalesce(item->>'id', '') !~ '^[A-Za-z0-9_-]{1,100}$'
       or coalesce(item->>'type', '') not in ('income', 'expense')
       or coalesce(item->>'amount', '') !~ '^[0-9]+$'
       or (item->>'amount')::numeric not between 1 and 100000000000
       or coalesce(length(item->>'title'), 0) not between 1 and 1000
       or coalesce(length(item->>'note'), 0) > 5000
       or coalesce(item->>'date', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Transaksi tidak valid';
    end if;

    perform (item->>'date')::date;

    if item->>'type' = 'income'
       and item->>'category' = 'Iuran'
       and (not coalesce(item->>'memberId' = any (member_ids), false)
            or not coalesce(item->>'duesPeriod' = any (period_ids), false)) then
      raise exception 'Alokasi iuran tidak valid';
    end if;

    total := total + case when item->>'type' = 'income'
                           then (item->>'amount')::numeric
                           else -(item->>'amount')::numeric end;
  end loop;

  if total < 0 then
    raise exception 'Saldo kas tidak boleh negatif';
  end if;

  update public.flex_wallet
  set state = (p_state - 'importSummary') || jsonb_build_object('demo', false, 'teamRosterVersion', 1),
      revision = revision + 1,
      updated_at = now(),
      updated_by = p_actor_user_id
  where singleton;

  return public.get_flex_wallet_snapshot(p_actor_user_id);
end;
$$;

create or replace function public.flex_record_transaction_events()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.flex_transaction_events(wallet_revision, kind, transaction_ids)
  select new.revision, tx->>'type', array_agg(tx->>'id' order by tx->>'id')
  from jsonb_array_elements(new.state->'transactions') tx
  where tx->>'type' in ('income', 'expense')
    and not exists (
      select 1
      from jsonb_array_elements(old.state->'transactions') prev
      where prev->>'id' = tx->>'id'
    )
  group by tx->>'type'
  on conflict (wallet_revision, kind) do nothing;
  return new;
end;
$$;

drop trigger if exists flex_wallet_transaction_events on public.flex_wallet;
create trigger flex_wallet_transaction_events
after update of state on public.flex_wallet
for each row execute function public.flex_record_transaction_events();

create or replace function public.flex_claim_reminder(
  p_user_id uuid,
  p_period_id text,
  p_day date
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  claimed uuid;
begin
  insert into public.flex_reminder_deliveries(user_id, period_id, day_jakarta, status, updated_at)
  values (p_user_id, p_period_id, p_day, 'processing', now())
  on conflict (user_id, period_id, day_jakarta) do update
    set status = 'processing', updated_at = now()
  where public.flex_reminder_deliveries.status = 'failed'
     or (public.flex_reminder_deliveries.status = 'processing'
         and public.flex_reminder_deliveries.updated_at < now() - interval '15 minutes')
  returning user_id into claimed;
  return claimed is not null;
end;
$$;

create or replace function public.flex_claim_push_test(p_user_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  claimed uuid;
begin
  insert into public.flex_push_test_limits(user_id, last_test_at)
  values (p_user_id, now())
  on conflict (user_id) do update set last_test_at = now()
  where public.flex_push_test_limits.last_test_at < now() - interval '60 seconds'
  returning user_id into claimed;
  return claimed is not null;
end;
$$;

create or replace function public.flex_claim_transaction_notice(
  p_event_id uuid,
  p_user_id uuid
)
returns boolean
language sql
security invoker
set search_path = public, pg_temp
as $$
  with claimed as (
    insert into public.flex_transaction_deliveries(event_id, user_id, status)
    values (p_event_id, p_user_id, 'sending')
    on conflict (event_id, user_id) do update
      set status = 'sending', updated_at = now()
    where public.flex_transaction_deliveries.status = 'failed'
       or (public.flex_transaction_deliveries.status = 'sending'
           and public.flex_transaction_deliveries.updated_at < now() - interval '1 minute')
    returning 1
  )
  select exists (select 1 from claimed);
$$;

revoke all on function public.get_flex_wallet_snapshot(uuid) from public;
revoke all on function public.save_flex_wallet(uuid, jsonb, bigint) from public;
revoke all on function public.flex_claim_reminder(uuid, text, date) from public;
revoke all on function public.flex_claim_push_test(uuid) from public;
revoke all on function public.flex_claim_transaction_notice(uuid, uuid) from public;
