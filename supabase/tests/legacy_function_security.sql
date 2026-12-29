-- Rollback-only tests for private helpers, backwards-compatible public RPCs, and RLS.
begin;
do $$ begin
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.prosecdef and
 (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))) then
  raise exception 'Client-executable public SECURITY DEFINER function remains';
 end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='civicraise_private' and p.proname<>'is_admin' and has_function_privilege('anon',p.oid,'EXECUTE')) then
  raise exception 'Anonymous role can execute private functions other than admin lookup';
 end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='civicraise_private' and p.prorettype='trigger'::regtype and has_function_privilege('authenticated',p.oid,'EXECUTE')) then
  raise exception 'Signed-in role can execute private trigger helpers';
 end if;
end $$;
insert into auth.users(id,email,raw_user_meta_data) values
 ('20000000-0000-0000-0000-000000000001','security-admin@example.invalid','{}'),
 ('20000000-0000-0000-0000-000000000002','security-citizen@example.invalid','{"role":"admin","full_name":"Security Test Citizen"}');
do $$ begin
 if (select role::text from public.profiles where id='20000000-0000-0000-0000-000000000002') is distinct from 'citizen' then
  raise exception 'Account creation failed or metadata elevated role';
 end if;
end $$;
update public.profiles set role='admin' where id='20000000-0000-0000-0000-000000000001';
-- Seed a pre-floor historical campaign in this rollback-only fixture, then restore enforcement.
alter table public.campaigns disable trigger campaign_goal_floor;
insert into public.campaigns(id,slug,title,status,goal_cents) values
 ('20000000-0000-0000-0000-000000000010','security-visible-test','Synthetic published campaign','PUBLISHED',10000),
 ('20000000-0000-0000-0000-000000000011','security-hidden-test','Synthetic private campaign','DRAFT',10000);
alter table public.campaigns enable trigger campaign_goal_floor;
insert into public.campaign_follows(campaign_id,user_id) values
 ('20000000-0000-0000-0000-000000000010','20000000-0000-0000-0000-000000000002'),
 ('20000000-0000-0000-0000-000000000011','20000000-0000-0000-0000-000000000002');
insert into public.campaign_events(id,campaign_id,created_by,title,starts_at,location) values
 ('20000000-0000-0000-0000-000000000020','20000000-0000-0000-0000-000000000010','20000000-0000-0000-0000-000000000001','Synthetic public event',now(),'Test'),
 ('20000000-0000-0000-0000-000000000021','20000000-0000-0000-0000-000000000011','20000000-0000-0000-0000-000000000001','Synthetic private event',now(),'Test');
insert into public.campaign_event_rsvps(event_id,user_id) values
 ('20000000-0000-0000-0000-000000000020','20000000-0000-0000-0000-000000000002'),
 ('20000000-0000-0000-0000-000000000021','20000000-0000-0000-0000-000000000002');
grant select on all tables in schema public to anon, authenticated;
grant update on public.profiles to authenticated;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
do $$ begin
 if public.is_admin() then raise exception 'Anonymous admin check returned true'; end if;
 if exists(select 1 from public.campaigns where id='20000000-0000-0000-0000-000000000010') then raise exception 'Unauthenticated campaign discovery exposed'; end if;
 if exists(select 1 from public.campaigns where id='20000000-0000-0000-0000-000000000011') then raise exception 'Private campaign visible'; end if;
 perform count(*) from public.deliverables;
 begin
  perform public.record_test_pledge('20000000-0000-0000-0000-000000000010','20000000-0000-0000-0000-000000000002',500,'test');
  raise exception 'Anonymous pledge accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
set local role authenticated;
do $$ begin
 if public.is_admin() then raise exception 'Citizen admin check returned true'; end if;
 if not exists(select 1 from public.campaigns where id='20000000-0000-0000-0000-000000000010') then raise exception 'Registered campaign discovery broken'; end if;
 update public.profiles set full_name='Updated Security Test Citizen' where id=auth.uid();
 if (select full_name from public.profiles where id=auth.uid()) is distinct from 'Updated Security Test Citizen' then raise exception 'Own profile update failed'; end if;
 begin
  update public.profiles set role='admin' where id=auth.uid();
  raise exception 'Citizen self-promoted'; exception when insufficient_privilege then null; when raise_exception then
  if sqlerrm not like 'Profile role cannot be changed%' then raise; end if;
 end;
 begin
  perform public.admin_advance_campaign('20000000-0000-0000-0000-000000000010','FUNDING');
  raise exception 'Citizen advanced campaign'; exception when insufficient_privilege then null; end;
 begin
  perform public.admin_review_campaign_proposal('20000000-0000-0000-0000-000000000010','APPROVED');
  raise exception 'Citizen reviewed proposal'; exception when insufficient_privilege then null; end;
 begin
  perform public.admin_select_bid('20000000-0000-0000-0000-000000000010');
  raise exception 'Citizen selected bid'; exception when insufficient_privilege then null; end;
 begin
  perform public.admin_set_milestone_due_at('20000000-0000-0000-0000-000000000010',now());
  raise exception 'Citizen edited milestone'; exception when insufficient_privilege then null; end;
 begin
  perform public.log_audit('SYNTHETIC','campaign','20000000-0000-0000-0000-000000000010');
  raise exception 'Citizen forged audit event'; exception when insufficient_privilege then null; end;
 if public.get_campaign_follower_count('20000000-0000-0000-0000-000000000010')<>1 then raise exception 'Visible follower count changed'; end if;
 if public.get_campaign_follower_count('20000000-0000-0000-0000-000000000011')<>0 then raise exception 'Hidden follower count leaked'; end if;
 if (select attendee_count from public.get_campaign_event_rsvp_counts(array['20000000-0000-0000-0000-000000000020'::uuid])) is distinct from 1::bigint then raise exception 'Visible RSVP count changed'; end if;
 if exists(select 1 from public.get_campaign_event_rsvp_counts(array['20000000-0000-0000-0000-000000000021'::uuid])) then raise exception 'Hidden RSVP count leaked'; end if;
 perform public.record_test_pledge('20000000-0000-0000-0000-000000000010',auth.uid(),500,'SECURITY-TEST-ONLY');
end $$;
reset role;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
set local role authenticated;
do $$ begin
 if not public.is_admin() then raise exception 'Admin access broken'; end if;
 if public.get_campaign_follower_count('20000000-0000-0000-0000-000000000011')<>1 then raise exception 'Admin private count broken'; end if;
 if (select attendee_count from public.get_campaign_event_rsvp_counts(array['20000000-0000-0000-0000-000000000021'::uuid])) is distinct from 1::bigint then raise exception 'Admin private RSVP count broken'; end if;
 perform public.log_audit('SYNTHETIC_SECURITY_TEST','campaign','20000000-0000-0000-0000-000000000010');
 if not exists(select 1 from public.audit_events where event_type='SYNTHETIC_SECURITY_TEST' and entity_id='20000000-0000-0000-0000-000000000010') then raise exception 'Admin audit failed'; end if;
 if not exists(select 1 from public.ledger_entries where campaign_id='20000000-0000-0000-0000-000000000010' and entry_type='TEST_PLEDGE' and amount_cents=500) then raise exception 'Mock pledge ledger failed'; end if;
end $$;
reset role;
rollback;
select 'legacy function security passed' as result;
