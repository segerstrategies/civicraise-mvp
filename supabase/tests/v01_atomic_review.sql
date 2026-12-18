
-- Disposable test database only. Everything (including fixtures) rolls back.
begin;
insert into auth.users(id,email) values
 ('10000000-0000-0000-0000-000000000001','review-admin@example.invalid'),
 ('10000000-0000-0000-0000-000000000002','review-citizen@example.invalid'),
 ('10000000-0000-0000-0000-000000000003','review-advocate@example.invalid'),
 ('10000000-0000-0000-0000-000000000004','review-outsider@example.invalid');
update public.profiles set role='admin' where id='10000000-0000-0000-0000-000000000001';
insert into public.advocate_profiles(id,firm_name) values('10000000-0000-0000-0000-000000000003','Synthetic test advocate');
insert into public.campaigns(id,slug,title,status,goal_cents) values('10000000-0000-0000-0000-000000000010','hr-5602-acceptance-test','Synthetic H.R. 5602 acceptance test','PUBLISHED',500);
insert into public.campaign_milestones(id,campaign_id,name,amount_cents,sequence) values
 ('10000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000010','First test milestone',250,1),
 ('10000000-0000-0000-0000-000000000012','10000000-0000-0000-0000-000000000010','Second test milestone',250,2);
insert into public.rfps(id,slug,campaign_id,title,budget_cents,status) values('10000000-0000-0000-0000-000000000020','synthetic-acceptance-rfp','10000000-0000-0000-0000-000000000010','Synthetic RFP',500,'OPEN');
-- Explicitly grant only the test permissions Supabase normally supplies.
grant insert,update on public.advocate_profiles,public.bids,public.pledges,public.deliverables,public.ratification_votes to authenticated;

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
set local role authenticated;
select public.record_test_pledge('10000000-0000-0000-0000-000000000010',auth.uid(),500,'SYNTHETIC-TEST');
do $$ begin
  if exists(select 1 from public.ledger_entries where campaign_id='10000000-0000-0000-0000-000000000010') then raise exception 'Citizen can read admin ledger'; end if;
  begin
    perform public.verify_advocate('10000000-0000-0000-0000-000000000003','verified');
    raise exception 'Citizen verified an advocate'; exception when insufficient_privilege then null; end;
  begin
    insert into public.pledges(campaign_id,user_id,amount_cents,provider) values('10000000-0000-0000-0000-000000000010',auth.uid(),999,'mock');
    raise exception 'Citizen bypassed pledge RPC'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
set local role authenticated;
do $$ begin
  begin
    update public.advocate_profiles set verification_status='verified' where id=auth.uid();
    raise exception 'Advocate self-verified'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
set local role authenticated;
select public.verify_advocate('10000000-0000-0000-0000-000000000003','verified');
select public.admin_advance_campaign('10000000-0000-0000-0000-000000000010','RFP_OPEN');
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
set local role authenticated;
insert into public.bids(id,rfp_id,advocate_id,amount_cents,proposal,status) values
 ('10000000-0000-0000-0000-000000000030','10000000-0000-0000-0000-000000000020',auth.uid(),500,'Synthetic bid for acceptance test','SUBMITTED');
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
set local role authenticated;
select public.admin_advance_campaign('10000000-0000-0000-0000-000000000010','BID_REVIEW');
select set_config('test.contract',public.admin_select_bid('10000000-0000-0000-0000-000000000030')->>'contract_id',true);
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000004',true);
set local role authenticated;
do $$ begin
  begin
    perform public.submit_deliverable(current_setting('test.contract')::uuid,'10000000-0000-0000-0000-000000000011','Unauthorized deliverable submission');
    raise exception 'Another account submitted a deliverable'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
set local role authenticated;
select set_config('test.deliverable',r->>'deliverableId',true),set_config('test.ballot',r->>'ballotId',true)
from (select public.submit_deliverable(current_setting('test.contract')::uuid,'10000000-0000-0000-0000-000000000011','Synthetic milestone deliverable for acceptance.') as r) x;
do $$ begin
  begin
    perform public.submit_deliverable(current_setting('test.contract')::uuid,'10000000-0000-0000-0000-000000000011','Duplicate synthetic milestone submission.');
    raise exception 'Duplicate accepted'; exception when check_violation then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000004',true);
set local role authenticated;
do $$ begin
  begin
    perform public.cast_vote(current_setting('test.ballot')::uuid,true);
    raise exception 'Nonbacker voted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
set local role authenticated;
do $$ begin
  if not exists(select 1 from public.deliverables where id=current_setting('test.deliverable')::uuid) then raise exception 'Backer cannot review work'; end if;
  if (public.cast_vote(current_setting('test.ballot')::uuid,false)->>'pledgedCents')::bigint<>500 then raise exception 'Wrong weight'; end if;
  perform public.cast_vote(current_setting('test.ballot')::uuid,true);
  begin
    perform public.finalize_ratification(current_setting('test.ballot')::uuid);
    raise exception 'Citizen finalized ballot'; exception when insufficient_privilege then null; end;
end $$;
select set_config('test.dispute',public.raise_dispute(current_setting('test.deliverable')::uuid,'Synthetic dispute reason for acceptance testing.')->>'disputeId',true);
do $$ begin
  begin
    perform public.cast_vote(current_setting('test.ballot')::uuid,true);
    raise exception 'Voting continued during a dispute'; exception when check_violation then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
set local role authenticated;
do $$ begin
  begin
    perform public.finalize_ratification(current_setting('test.ballot')::uuid);
    raise exception 'Disputed ballot finalized'; exception when check_violation then null; end;
end $$;
select public.resolve_dispute(current_setting('test.dispute')::uuid,'CURED');
reset role;
-- Force failure at the ledger write; the entire finalization must roll back.
create function public.test_fail_ledger() returns trigger language plpgsql as $$ begin
  if new.entry_type='RATIFICATION_APPROVED' then raise exception using errcode='23514',message='Synthetic ledger failure'; end if;
  return new;
end $$;
create trigger test_fail_ledger before insert on public.ledger_entries for each row execute function public.test_fail_ledger();
set local role authenticated;
do $$ begin
  begin
    perform public.finalize_ratification(current_setting('test.ballot')::uuid);
    raise exception 'Ledger failure did not abort finalization';
  exception when check_violation then
    if sqlerrm<>'Synthetic ledger failure' then raise; end if;
  end;
  if (select status from public.ratification_ballots where id=current_setting('test.ballot')::uuid)<>'OPEN' then raise exception 'Ballot was partially finalized'; end if;
  if (select status from public.campaigns where id='10000000-0000-0000-0000-000000000010')<>'BACKER_REVIEW' then raise exception 'Campaign was partially finalized'; end if;
  if (select status from public.deliverables where id=current_setting('test.deliverable')::uuid)<>'SUBMITTED' then raise exception 'Deliverable was partially finalized'; end if;
end $$;
reset role;
drop trigger test_fail_ledger on public.ledger_entries;
set local role authenticated;
do $$ begin
  if (public.finalize_ratification(current_setting('test.ballot')::uuid)->>'campaignStatus')<>'MILESTONE_ACTIVE' then raise exception 'First milestone did not advance correctly'; end if;
  begin
    perform public.finalize_ratification(current_setting('test.ballot')::uuid);
    raise exception 'Ballot finalized twice'; exception when check_violation then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
set local role authenticated;
select set_config('test.deliverable',r->>'deliverableId',true),set_config('test.ballot',r->>'ballotId',true)
from (select public.submit_deliverable(current_setting('test.contract')::uuid,'10000000-0000-0000-0000-000000000012','Synthetic second milestone for acceptance.') as r) x;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
set local role authenticated;
select public.cast_vote(current_setting('test.ballot')::uuid,true);
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
set local role authenticated;
do $$ begin
  if (public.finalize_ratification(current_setting('test.ballot')::uuid)->>'campaignStatus')<>'DISBURSEMENT_PENDING' then raise exception 'MVP final milestone did not reach simulated release'; end if;
  if (select count(*) from public.ledger_entries where campaign_id='10000000-0000-0000-0000-000000000010' and entry_type='RATIFICATION_APPROVED')<>2 then raise exception 'Missing or duplicate ratification ledger entries'; end if;
  if not exists(select 1 from public.ledger_entries where campaign_id='10000000-0000-0000-0000-000000000010' and entry_type='TEST_PLEDGE' and reference_id is not null and amount_cents=500) then raise exception 'Missing linked mock pledge ledger entry'; end if;
  if (select count(*) from public.audit_events where event_type='RATIFICATION_FINALIZED' and (payload->>'testMoneyOnly')::boolean)<>2 then raise exception 'Missing or duplicate finalization audit events'; end if;
end $$;
reset role;
rollback;
