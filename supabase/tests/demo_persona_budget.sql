-- Runs against the disposable local test database after existing fixtures.
begin;
insert into auth.users(id,email,raw_user_meta_data)
values ('10000000-0000-4000-8000-000000000099','budget-fixture@civicraise-test.invalid','{"full_name":"DEMO budget test"}'::jsonb);
insert into public.demo_personas(user_id,affiliation,background)
values ('10000000-0000-4000-8000-000000000099','Independent','A fictional profile for testing the simulated budget.');
-- Seed a pre-floor historical campaign in this rollback-only fixture, then restore enforcement.
alter table public.campaigns disable trigger campaign_goal_floor;
insert into public.campaigns(id,slug,title,goal_cents,raised_cents,status)
values ('20000000-0000-4000-8000-000000000099','demo-budget-fixture','DEMO budget fixture',100000,0,'PUBLISHED');
alter table public.campaigns enable trigger campaign_goal_floor;
insert into public.pledges(campaign_id,user_id,amount_cents,provider)
values ('20000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099',9900,'mock');
do $$ begin
  begin
    insert into public.pledges(campaign_id,user_id,amount_cents,provider)
    values ('20000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099',101,'mock');
    raise exception 'Demo budget was exceeded';
  exception when check_violation then null;
  end;
  begin
    insert into public.pledges(campaign_id,user_id,amount_cents,provider)
    values ('20000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099',1,'real');
    raise exception 'Non-test pledge was accepted';
  exception when check_violation then null;
  end;
end $$;
insert into public.pledges(campaign_id,user_id,amount_cents,provider)
values ('20000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099',100,'mock');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000099',true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.demo_personas where user_id = '10000000-0000-4000-8000-000000000099') <> 1 then
    raise exception 'Demo user cannot read their own profile';
  end if;
  if has_table_privilege('authenticated','public.demo_personas','UPDATE') then
    raise exception 'Authenticated users must not be able to change demo budgets';
  end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000098',true);
do $$ begin
  if exists (select 1 from public.demo_personas where user_id = '10000000-0000-4000-8000-000000000099') then
    raise exception 'Another user can read the demo profile';
  end if;
end $$;
reset role;
rollback;
