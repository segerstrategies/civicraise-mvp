
-- Transactional test-money workflow. Private privileged implementations are
-- reachable only via narrow authenticated, SECURITY INVOKER RPC wrappers.
-- No existing campaign data is modified by this migration.
create schema if not exists civicraise_private;
revoke all on schema civicraise_private from public, anon;
grant usage on schema civicraise_private to authenticated;

create or replace function civicraise_private.submit_deliverable(p_contract_id uuid,p_milestone_id uuid,p_description text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cid uuid; cstatus public.campaign_status; did uuid; bid uuid;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='Sign in required.'; end if;
  if p_description is null or length(trim(p_description)) not between 20 and 5000 then
    raise exception using errcode='22023',message='Enter a 20–5,000 character description.'; end if;
  select r.campaign_id into cid from public.contracts c join public.rfps r on r.id=c.rfp_id
    where c.id=p_contract_id and c.advocate_id=auth.uid();
  if not found then raise exception using errcode='42501',message='Contract not found for this advocate.'; end if;
  select status into cstatus from public.campaigns where id=cid for update;
  if cstatus not in ('CONTRACT_ACTIVE','MILESTONE_ACTIVE','CURE_REQUIRED') then
    raise exception using errcode='23514',message='Campaign is not accepting deliverables.'; end if;
  if not exists(select 1 from public.contracts c join public.advocate_profiles a on a.id=c.advocate_id
      where c.id=p_contract_id and c.advocate_id=auth.uid() and c.status in ('ACTIVE','IN_PROGRESS') and a.verification_status='verified') then
    raise exception using errcode='42501',message='An active contract and verified advocate are required.'; end if;
  if not exists(select 1 from public.campaign_milestones where id=p_milestone_id and campaign_id=cid) then
    raise exception using errcode='22023',message='Milestone does not belong to this campaign.'; end if;
  if exists(select 1 from public.deliverables where contract_id=p_contract_id and milestone_id=p_milestone_id and status in ('SUBMITTED','ACCEPTED','DISPUTED'))
      or exists(select 1 from public.ratification_ballots where campaign_id=cid and status='OPEN') then
    raise exception using errcode='23514',message='A deliverable or open ballot already exists.'; end if;
  insert into public.deliverables(contract_id,milestone_id,description,status)
    values(p_contract_id,p_milestone_id,trim(p_description),'SUBMITTED') returning id into did;
  insert into public.ratification_ballots(campaign_id,deliverable_id,status,quorum_percent,approval_percent)
    values(cid,did,'OPEN',60,85) returning id into bid;
  update public.campaigns set status='BACKER_REVIEW' where id=cid;
  insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'DELIVERABLE_SUBMITTED','deliverable',did,jsonb_build_object('contract_id',p_contract_id,'milestone_id',p_milestone_id,'ballot_id',bid));
  return jsonb_build_object('message','Deliverable submitted and backer review opened.','deliverableId',did,'ballotId',bid);
end;
$$;

create or replace function civicraise_private.cast_vote(p_ballot_id uuid,p_approve boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cid uuid; cstatus public.campaign_status; b public.ratification_ballots%rowtype; weight bigint;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='Sign in required.'; end if;
  if p_approve is null then raise exception using errcode='22023',message='Vote is required.'; end if;
  select campaign_id into cid from public.ratification_ballots where id=p_ballot_id;
  if not found then raise exception using errcode='P0002',message='Ballot not found.'; end if;
  select status into cstatus from public.campaigns where id=cid for update;
  select * into b from public.ratification_ballots where id=p_ballot_id for update;
  if b.status is distinct from 'OPEN' or cstatus is distinct from 'BACKER_REVIEW'
      or not exists(select 1 from public.deliverables where id=b.deliverable_id and status in ('SUBMITTED','ACCEPTED')) then
    raise exception using errcode='23514',message='Voting is closed or paused.'; end if;
  select coalesce(sum(amount_cents),0) into weight from public.pledges where campaign_id=cid and user_id=auth.uid() and provider='mock';
  if weight<=0 then raise exception using errcode='42501',message='Only campaign backers can vote.'; end if;
  insert into public.ratification_votes(ballot_id,user_id,pledged_cents,approve)
    values(p_ballot_id,auth.uid(),weight,p_approve)
    on conflict(ballot_id,user_id) do update set approve=excluded.approve,pledged_cents=excluded.pledged_cents;
  insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'RATIFICATION_VOTE_RECORDED','ballot',p_ballot_id,jsonb_build_object('pledged_cents',weight));
  return jsonb_build_object('message','Vote recorded.','pledgedCents',weight);
end;
$$;

create or replace function civicraise_private.finalize_ratification(p_ballot_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cid uuid; cstatus public.campaign_status; b public.ratification_ballots%rowtype;
  d public.deliverables%rowtype; total numeric; participating numeric; yes numeric; no numeric;
  quorum_met boolean; approval_met boolean; approved boolean; result text; next_status public.campaign_status;
begin
  if auth.uid() is null or not public.is_admin() then raise exception using errcode='42501',message='Admin access required.'; end if;
  select campaign_id into cid from public.ratification_ballots where id=p_ballot_id;
  if not found then raise exception using errcode='P0002',message='Ballot not found.'; end if;
  select status into cstatus from public.campaigns where id=cid for update;
  select * into b from public.ratification_ballots where id=p_ballot_id for update;
  select * into d from public.deliverables where id=b.deliverable_id for update;
  if b.status is distinct from 'OPEN' or cstatus is distinct from 'BACKER_REVIEW'
      or d.id is null or d.status not in ('SUBMITTED','ACCEPTED')
      or exists(select 1 from public.disputes where deliverable_id=d.id and status='OPEN') then
    raise exception using errcode='23514',message='Ballot is closed, disputed, or not ready.'; end if;
  if not exists(select 1 from public.contracts c join public.rfps r on r.id=c.rfp_id where c.id=d.contract_id and r.campaign_id=cid) then
    raise exception using errcode='23514',message='Ballot and deliverable campaign do not match.'; end if;
  -- Use eligible actual mock pledges, not a client-supplied vote weight.
  with backers as (select user_id,sum(amount_cents) as weight from public.pledges where campaign_id=cid and provider='mock' group by user_id)
    select coalesce(sum(backers.weight),0),
      coalesce(sum(backers.weight) filter(where v.id is not null),0),
      coalesce(sum(backers.weight) filter(where v.approve),0),
      coalesce(sum(backers.weight) filter(where not v.approve),0)
    into total,participating,yes,no
    from backers left join public.ratification_votes v on v.user_id=backers.user_id and v.ballot_id=p_ballot_id;
  quorum_met := total>0 and participating*100>=total*b.quorum_percent;
  approval_met := participating>0 and yes*100>=participating*b.approval_percent;
  approved := quorum_met and approval_met;
  result := case when approved then 'RATIFIED' else 'REJECTED' end;
  update public.ratification_ballots set status=result where id=p_ballot_id;
  update public.deliverables set status=case when approved then 'ACCEPTED' else 'REJECTED' end where id=d.id;
  if not approved then next_status := 'CURE_REQUIRED';
  elsif exists(select 1 from public.campaign_milestones m where m.campaign_id=cid and not exists(
    select 1 from public.deliverables other_d join public.ratification_ballots other_b on other_b.deliverable_id=other_d.id
      where other_d.milestone_id=m.id and other_d.contract_id=d.contract_id and other_b.status='RATIFIED')) then
    next_status := 'MILESTONE_ACTIVE';
  else next_status := 'DISBURSEMENT_PENDING'; end if;
  update public.campaigns set status=next_status where id=cid;
  insert into public.ledger_entries(campaign_id,entry_type,amount_cents,reference_type,reference_id)
    values(cid,case when approved then 'RATIFICATION_APPROVED' else 'RATIFICATION_REJECTED' end,0,'ratification_ballot',p_ballot_id);
  insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'RATIFICATION_FINALIZED','ballot',p_ballot_id,jsonb_build_object(
      'totalPledged',total,'participating',participating,'yes',yes,'no',no,'quorumMet',quorum_met,'approvalMet',approval_met,'approved',approved,'campaignStatus',next_status,'testMoneyOnly',true));
  return jsonb_build_object('message','Ballot finalized: '||result||'.','totalPledged',total,'participating',participating,'yes',yes,'no',no,'quorumMet',quorum_met,'approvalMet',approval_met,'campaignStatus',next_status);
end;
$$;

create or replace function civicraise_private.raise_dispute(p_deliverable_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cid uuid; cstatus public.campaign_status; ds text; did uuid;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='Sign in required.'; end if;
  if p_reason is null or length(trim(p_reason)) not between 10 and 2000 then
    raise exception using errcode='22023',message='Enter a 10–2,000 character reason.'; end if;
  select r.campaign_id into cid from public.deliverables d join public.contracts c on c.id=d.contract_id join public.rfps r on r.id=c.rfp_id where d.id=p_deliverable_id;
  if not found then raise exception using errcode='P0002',message='Deliverable not found.'; end if;
  select status into cstatus from public.campaigns where id=cid for update;
  if not exists(select 1 from public.pledges where campaign_id=cid and user_id=auth.uid() and provider='mock') then
    raise exception using errcode='42501',message='Only campaign backers can raise a dispute.'; end if;
  select status into ds from public.deliverables where id=p_deliverable_id for update;
  if cstatus is distinct from 'BACKER_REVIEW' or ds is distinct from 'SUBMITTED'
      or not exists(select 1 from public.ratification_ballots where campaign_id=cid and deliverable_id=p_deliverable_id and status='OPEN')
      or exists(select 1 from public.disputes where deliverable_id=p_deliverable_id and status='OPEN') then
    raise exception using errcode='23514',message='Only undisputed deliverables under backer review can be disputed.'; end if;
  insert into public.disputes(deliverable_id,raised_by,reason,status)
    values(p_deliverable_id,auth.uid(),trim(p_reason),'OPEN') returning id into did;
  update public.deliverables set status='DISPUTED' where id=p_deliverable_id;
  update public.campaigns set status='DISPUTED' where id=cid;
  insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'DISPUTE_RAISED','deliverable',p_deliverable_id,jsonb_build_object('dispute_id',did));
  return jsonb_build_object('message','Dispute recorded and campaign frozen for review.','disputeId',did);
end;
$$;

create or replace function civicraise_private.resolve_dispute(p_dispute_id uuid,p_resolution text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cid uuid; cstatus public.campaign_status; did uuid; ds text;
begin
  if auth.uid() is null or not public.is_admin() then raise exception using errcode='42501',message='Admin access required.'; end if;
  if p_resolution is null or p_resolution not in ('CURED','UPHELD','RESOLVED') then raise exception using errcode='22023',message='Invalid resolution.'; end if;
  select r.campaign_id,x.deliverable_id into cid,did from public.disputes x join public.deliverables d on d.id=x.deliverable_id join public.contracts c on c.id=d.contract_id join public.rfps r on r.id=c.rfp_id where x.id=p_dispute_id;
  if not found then raise exception using errcode='P0002',message='Dispute not found.'; end if;
  select status into cstatus from public.campaigns where id=cid for update;
  select status into ds from public.disputes where id=p_dispute_id for update;
  if cstatus is distinct from 'DISPUTED' or ds is distinct from 'OPEN'
      or not exists(select 1 from public.deliverables where id=did and status='DISPUTED') then
    raise exception using errcode='23514',message='Dispute is not open.'; end if;
  update public.disputes set status=p_resolution,resolved_at=now(),resolved_by=auth.uid() where id=p_dispute_id;
  if p_resolution='UPHELD' then
    update public.deliverables set status='REJECTED' where id=did;
    update public.ratification_ballots set status='REJECTED' where deliverable_id=did and status='OPEN';
    update public.campaigns set status='CURE_REQUIRED' where id=cid;
  else
    update public.deliverables set status='SUBMITTED' where id=did;
    update public.campaigns set status='BACKER_REVIEW' where id=cid;
  end if;
  insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'DISPUTE_RESOLVED','dispute',p_dispute_id,jsonb_build_object('resolution',p_resolution,'deliverable_id',did));
  return jsonb_build_object('message','Dispute '||lower(p_resolution)||'.');
end;
$$;

-- All privileged writes go through scoped RPCs, not broad end-user table policies.
drop policy if exists "deliverables advocate insert" on public.deliverables;
drop policy if exists "deliverables advocate update" on public.deliverables;
drop policy if exists "votes self insert" on public.ratification_votes;
drop policy if exists "pledges self insert" on public.pledges;
-- Existing pledge RPC remains the only citizen pledge write path.
-- Limit ledger reads to admins; the citizen dashboard reads its own pledge rows.
drop policy if exists "ledger public read" on public.ledger_entries;
drop policy if exists "ledger participant read" on public.ledger_entries;
grant select on public.ledger_entries to authenticated;

-- Keep ballot vote weight aligned with simulated pledges (also enforced by RPC).
create or replace function public.validate_ratification_vote()
returns trigger language plpgsql security definer set search_path = '' as $$
declare expected bigint;
begin
  select coalesce(sum(p.amount_cents),0) into expected from public.pledges p join public.ratification_ballots b on b.campaign_id=p.campaign_id
    where b.id=new.ballot_id and p.user_id=new.user_id and p.provider='mock';
  if expected<=0 then raise exception 'Only campaign backers may vote'; end if;
  new.pledged_cents:=expected;
  return new;
end;
$$;
revoke all on function public.validate_ratification_vote() from public, anon, authenticated;

-- Prevent advocate self-verification. Admins may manage verification; users
-- may edit profile fields but cannot assign themselves verified status.
create or replace function civicraise_private.guard_advocate_verification()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op='INSERT' then
      if new.verification_status is distinct from 'pending' then raise exception using errcode='42501',message='Only admins verify advocates.'; end if;
    elsif new.verification_status is distinct from old.verification_status then
      raise exception using errcode='42501',message='Only admins verify advocates.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function civicraise_private.guard_advocate_verification() from public, anon, authenticated;
drop trigger if exists guard_advocate_verification on public.advocate_profiles;
create trigger guard_advocate_verification before insert or update on public.advocate_profiles
for each row execute function civicraise_private.guard_advocate_verification();
drop policy if exists "advocate admin update" on public.advocate_profiles;
create policy "advocate admin update" on public.advocate_profiles for update to authenticated using(public.is_admin()) with check(public.is_admin());

-- An advocate may submit a valid new bid, never award or rewrite its own bid.
drop policy if exists "bids advocate update" on public.bids;
drop policy if exists "bids self insert" on public.bids;
create policy "bids self insert" on public.bids for insert to authenticated with check (
  advocate_id=auth.uid() and status='SUBMITTED' and amount_cents>0
  and length(trim(proposal)) between 20 and 5000 and exists(
    select 1 from public.rfps r join public.campaigns c on c.id=r.campaign_id
      where r.id=rfp_id and r.status='OPEN' and c.status='RFP_OPEN' and amount_cents<=r.budget_cents
  )
);

revoke all on function civicraise_private.submit_deliverable(uuid,uuid,text) from public, anon;
grant execute on function civicraise_private.submit_deliverable(uuid,uuid,text) to authenticated;
create or replace function public.submit_deliverable(p_contract_id uuid,p_milestone_id uuid,p_description text) returns jsonb
language sql security invoker set search_path = '' as $$
  select civicraise_private.submit_deliverable(p_contract_id,p_milestone_id,p_description);
$$;
revoke all on function public.submit_deliverable(uuid,uuid,text) from public, anon;
grant execute on function public.submit_deliverable(uuid,uuid,text) to authenticated;

revoke all on function civicraise_private.cast_vote(uuid,boolean) from public, anon;
grant execute on function civicraise_private.cast_vote(uuid,boolean) to authenticated;
create or replace function public.cast_vote(p_ballot_id uuid,p_approve boolean) returns jsonb
language sql security invoker set search_path = '' as $$
  select civicraise_private.cast_vote(p_ballot_id,p_approve);
$$;
revoke all on function public.cast_vote(uuid,boolean) from public, anon;
grant execute on function public.cast_vote(uuid,boolean) to authenticated;

revoke all on function civicraise_private.finalize_ratification(uuid) from public, anon;
grant execute on function civicraise_private.finalize_ratification(uuid) to authenticated;
create or replace function public.finalize_ratification(p_ballot_id uuid) returns jsonb
language sql security invoker set search_path = '' as $$
  select civicraise_private.finalize_ratification(p_ballot_id);
$$;
revoke all on function public.finalize_ratification(uuid) from public, anon;
grant execute on function public.finalize_ratification(uuid) to authenticated;

revoke all on function civicraise_private.raise_dispute(uuid,text) from public, anon;
grant execute on function civicraise_private.raise_dispute(uuid,text) to authenticated;
create or replace function public.raise_dispute(p_deliverable_id uuid,p_reason text) returns jsonb
language sql security invoker set search_path = '' as $$
  select civicraise_private.raise_dispute(p_deliverable_id,p_reason);
$$;
revoke all on function public.raise_dispute(uuid,text) from public, anon;
grant execute on function public.raise_dispute(uuid,text) to authenticated;

revoke all on function civicraise_private.resolve_dispute(uuid,text) from public, anon;
grant execute on function civicraise_private.resolve_dispute(uuid,text) to authenticated;
create or replace function public.resolve_dispute(p_dispute_id uuid,p_resolution text) returns jsonb
language sql security invoker set search_path = '' as $$
  select civicraise_private.resolve_dispute(p_dispute_id,p_resolution);
$$;
revoke all on function public.resolve_dispute(uuid,text) from public, anon;
grant execute on function public.resolve_dispute(uuid,text) to authenticated;

-- Link new mock pledge ledger records to their originating pledge and audit event.
-- Allow a bounded custom demo pledge while preserving authenticated ownership,
-- campaign-state checks, and atomic ledger updates.
create or replace function public.record_test_pledge(
  p_campaign_id uuid,
  p_user_id uuid,
  p_amount_cents bigint,
  p_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_raised bigint;
  v_goal bigint;
  v_status public.campaign_status;
  v_pledge_id uuid;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception using errcode = '42501', message = 'Authenticated user mismatch.';
  end if;

  if p_amount_cents is null or p_amount_cents < 99 or p_amount_cents > 1000000 then
    raise exception using errcode = '22023', message = 'Choose a test pledge between $0.99 and $10,000.';
  end if;

  if p_reference is null or length(p_reference) > 100 then
    raise exception using errcode = '22023', message = 'A valid test pledge reference is required.';
  end if;

  select raised_cents, goal_cents, status
    into v_raised, v_goal, v_status
  from public.campaigns
  where id = p_campaign_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Campaign not found.';
  end if;

  if v_status not in ('PUBLISHED', 'FUNDING') then
    raise exception using errcode = '23514', message = 'Campaign is not accepting pledges.';
  end if;

  v_raised := v_raised + p_amount_cents;

  insert into public.pledges(campaign_id, user_id, amount_cents, provider, provider_reference)
  values (p_campaign_id, p_user_id, p_amount_cents, 'mock', p_reference) returning id into v_pledge_id;

  update public.campaigns
  set raised_cents = v_raised,
      status = case when v_raised >= v_goal then 'FUNDED'::public.campaign_status else 'FUNDING'::public.campaign_status end
  where id = p_campaign_id;

  insert into public.ledger_entries(campaign_id, entry_type, amount_cents, reference_type, reference_id)
  values (p_campaign_id, 'TEST_PLEDGE', p_amount_cents, 'pledge', v_pledge_id);
  insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(p_user_id,'TEST_PLEDGE_RECORDED','pledge',v_pledge_id,jsonb_build_object('campaign_id',p_campaign_id,'amount_cents',p_amount_cents,'testMoneyOnly',true));

  return jsonb_build_object(
    'raised_cents', v_raised,
    'goal_cents', v_goal,
    'status', case when v_raised >= v_goal then 'FUNDED' else 'FUNDING' end
  );
end;
$$;

revoke all on function public.record_test_pledge(uuid, uuid, bigint, text) from public, anon;
grant execute on function public.record_test_pledge(uuid, uuid, bigint, text) to authenticated;

-- Admin verification must be atomic and cannot silently update zero rows.
create or replace function civicraise_private.verify_advocate(p_advocate_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception using errcode='42501',message='Admin access required.'; end if;
  if p_status is null or p_status not in ('verified','rejected','pending') then
    raise exception using errcode='22023',message='Invalid verification status.'; end if;
  update public.advocate_profiles set verification_status=p_status where id=p_advocate_id;
  if not found then raise exception using errcode='P0002',message='Advocate profile not found.'; end if;
  insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'ADVOCATE_VERIFICATION_CHANGED','advocate',p_advocate_id,jsonb_build_object('status',p_status));
  return jsonb_build_object('message','Advocate marked '||p_status||'.');
end;
$$;
revoke all on function civicraise_private.verify_advocate(uuid,text) from public, anon;
grant execute on function civicraise_private.verify_advocate(uuid,text) to authenticated;
create or replace function public.verify_advocate(p_advocate_id uuid,p_status text)
returns jsonb language sql security invoker set search_path = '' as $$
  select civicraise_private.verify_advocate(p_advocate_id,p_status);
$$;
revoke all on function public.verify_advocate(uuid,text) from public, anon;
grant execute on function public.verify_advocate(uuid,text) to authenticated;
-- The legacy arbitrary audit RPC is no longer available to ordinary users.
create or replace function public.log_audit(p_event text,p_entity_type text,p_entity_id uuid,p_payload jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception using errcode='42501',message='Admin access required.'; end if;
  insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),p_event,p_entity_type,p_entity_id,p_payload);
end;
$$;
revoke all on function public.log_audit(text,text,uuid,jsonb) from public, anon;
grant execute on function public.log_audit(text,text,uuid,jsonb) to authenticated;
