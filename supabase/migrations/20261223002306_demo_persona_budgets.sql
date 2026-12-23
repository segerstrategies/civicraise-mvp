-- Separately labeled synthetic profiles. This does not affect ordinary users.
create table public.demo_personas (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  affiliation text not null check (affiliation in ('Republican', 'Independent', 'Democrat', 'Lobbyist')),
  background text not null check (length(trim(background)) between 20 and 2000),
  budget_cents bigint not null default 10000 check (budget_cents = 10000),
  created_at timestamptz not null default now()
);
alter table public.demo_personas enable row level security;
create policy "demo personas visible to owner and admin" on public.demo_personas
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
revoke all on public.demo_personas from public, anon, authenticated;
grant select on public.demo_personas to authenticated;
create unique index demo_persona_pledge_reference_unique on public.pledges (user_id, provider_reference)
  where provider = 'mock' and provider_reference like 'DEMO-PERSONA-V1-%';

-- Serialize each demo user's pledges so concurrent requests cannot exceed their
-- $100 simulated allowance. Non-demo accounts retain their existing behavior.
create or replace function civicraise_private.enforce_demo_persona_budget()
returns trigger language plpgsql security definer set search_path = '' as $$
declare allowance bigint; spent numeric;
begin
  select budget_cents into allowance from public.demo_personas where user_id = new.user_id for update;
  if not found then return new; end if;
  if new.provider is distinct from 'mock' then
    raise exception using errcode='23514', message='Demo personas can only use test money.';
  end if;
  select coalesce(sum(amount_cents), 0) into spent from public.pledges where user_id = new.user_id and provider = 'mock';
  if spent + new.amount_cents > allowance then
    raise exception using errcode='23514', message='This demo persona has insufficient test funds.';
  end if;
  return new;
end;
$$;
revoke all on function civicraise_private.enforce_demo_persona_budget() from public, anon, authenticated;
create trigger enforce_demo_persona_budget before insert on public.pledges
  for each row execute function civicraise_private.enforce_demo_persona_budget();
