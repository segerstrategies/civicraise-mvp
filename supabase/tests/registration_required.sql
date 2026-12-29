-- Guest access is rejected before data or application use, with no persistent fixtures.
begin;
do $$ begin
  begin
    insert into auth.users(id,email,is_anonymous) values('30000000-0000-0000-0000-000000000001',null,true);
    raise exception 'Anonymous registration was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
insert into auth.users(id,email) values('30000000-0000-0000-0000-000000000002','registration-test@example.invalid');
-- Seed a pre-floor historical campaign in this rollback-only fixture, then restore enforcement.
alter table public.campaigns disable trigger campaign_goal_floor;
insert into public.campaigns(id,slug,title,status,goal_cents) values('30000000-0000-0000-0000-000000000010','registration-test','Synthetic registration test','PUBLISHED',1000);
alter table public.campaigns enable trigger campaign_goal_floor;
grant select on public.campaigns to anon,authenticated;
set local role anon;
do $$ begin
  if exists(select 1 from public.campaigns) then raise exception 'Guest can read application data'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000002',true);
set local role authenticated;
do $$ begin
  if not exists(select 1 from public.campaigns where id='30000000-0000-0000-0000-000000000010') then raise exception 'Registered user cannot discover campaign'; end if;
end $$;
reset role;
rollback;
select 'registration security passed' as result;
