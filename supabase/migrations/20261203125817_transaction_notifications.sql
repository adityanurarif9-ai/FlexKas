begin;
create table if not exists public.flex_transaction_events (
 id uuid primary key default gen_random_uuid(),
 wallet_revision bigint not null,
 kind text not null check (kind in ('income','expense')),
 transaction_ids text[] not null,
 created_at timestamptz not null default now(),
 unique(wallet_revision,kind)
);
create index if not exists flex_transaction_events_recent on public.flex_transaction_events(created_at desc);
alter table public.flex_transaction_events enable row level security;
revoke all on public.flex_transaction_events from public,anon,authenticated;
grant select on public.flex_transaction_events to authenticated;
grant all on public.flex_transaction_events to service_role;
drop policy if exists flex_team_transaction_events on public.flex_transaction_events;
create policy flex_team_transaction_events on public.flex_transaction_events for select to authenticated using (public.flex_has_profile());

-- Called inside the validated wallet save, so events commit or roll back with cash.
-- Existing cash is not backfilled; edits/removals do not create a new alert.
create or replace function public.flex_record_transaction_events() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 insert into public.flex_transaction_events(wallet_revision,kind,transaction_ids)
 select new.revision,tx->>'type',array_agg(tx->>'id' order by tx->>'id')
 from jsonb_array_elements(new.state->'transactions') tx
 where tx->>'type' in ('income','expense') and not exists (
   select 1 from jsonb_array_elements(old.state->'transactions') prev where prev->>'id'=tx->>'id'
 ) group by tx->>'type' on conflict(wallet_revision,kind) do nothing;
 return new;
end; $$;
revoke all on function public.flex_record_transaction_events() from public,anon,authenticated;
drop trigger if exists flex_wallet_transaction_events on public.flex_wallet;
create trigger flex_wallet_transaction_events after update of state on public.flex_wallet
for each row execute function public.flex_record_transaction_events();

create table if not exists public.flex_transaction_deliveries (
 event_id uuid not null references public.flex_transaction_events(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null check(status in ('sending','sent','failed')),
 updated_at timestamptz not null default now(),
 primary key(event_id,user_id)
);
alter table public.flex_transaction_deliveries enable row level security;
revoke all on public.flex_transaction_deliveries from public,anon,authenticated;
grant all on public.flex_transaction_deliveries to service_role;
create or replace function public.flex_claim_transaction_notice(p_event_id uuid,p_user_id uuid) returns boolean
language sql security invoker set search_path='' as $$
 with claimed as (
 insert into public.flex_transaction_deliveries(event_id,user_id,status) values(p_event_id,p_user_id,'sending')
 on conflict(event_id,user_id) do update set status='sending',updated_at=now()
 where public.flex_transaction_deliveries.status='failed' or
 (public.flex_transaction_deliveries.status='sending' and public.flex_transaction_deliveries.updated_at<now()-interval '1 minute')
 returning 1
 ) select exists(select 1 from claimed);
$$;
revoke all on function public.flex_claim_transaction_notice(uuid,uuid) from public,anon,authenticated;
grant execute on function public.flex_claim_transaction_notice(uuid,uuid) to service_role;
commit;
