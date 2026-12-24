-- Enforce AAL2 for administrators after they enroll an authenticator.
-- Existing administrator has no factor yet; enrolment must be completed before
-- mandatory enforcement can be enabled without risking account lockout.
create or replace function civicraise_private.is_admin()
returns boolean language sql stable security definer set search_path=''
as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='admin')
     and (coalesce(auth.jwt()->>'aal','aal1')='aal2'
          or not exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified'));
$$;
CREATE OR REPLACE FUNCTION civicraise_private.admin_advance_campaign(p_campaign_id uuid, p_target_status text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
    declare
      v_current public.campaign_status;
        v_allowed text[];
    v_reason text;
    v_error text;
    begin
    if auth.uid() is null or not civicraise_private.is_admin() then
    raise exception using errcode = '42501', message = 'Admin access required.';
    end if;

    select status into v_current
    from public.campaigns
    where id = p_campaign_id
    for update;

    if not found then
    v_reason := 'Campaign not found.';
    insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'CAMPAIGN_TRANSITION_REJECTED','campaign',p_campaign_id,
    jsonb_build_object('to',p_target_status,'reason',v_reason));
    return jsonb_build_object('ok',false,'message',v_reason);
    end if;

    v_allowed := case v_current::text
    when 'DRAFT' then array['UNDER_REVIEW']::text[]
    when 'UNDER_REVIEW' then array['PUBLISHED']::text[]
    when 'PUBLISHED' then array['FUNDING']::text[]
    when 'FUNDING' then array['FUNDED']::text[]
    when 'FUNDED' then array['RFP_OPEN']::text[]
    when 'RFP_OPEN' then array['BID_REVIEW','RFP_CLOSED']::text[]
    when 'BID_REVIEW' then array['ADVOCATE_SELECTED','RFP_CLOSED']::text[]
    when 'ADVOCATE_SELECTED' then array['CONTRACT_ACTIVE']::text[]
    when 'CONTRACT_ACTIVE' then array['MILESTONE_ACTIVE']::text[]
    when 'MILESTONE_ACTIVE' then array['DELIVERABLE_SUBMITTED','BACKER_REVIEW']::text[]
    when 'DELIVERABLE_SUBMITTED' then array['TECHNICAL_REVIEW']::text[]
    when 'TECHNICAL_REVIEW' then array['BACKER_REVIEW','CURE_REQUIRED']::text[]
    when 'BACKER_REVIEW' then array['RATIFIED','DISPUTED']::text[]
    when 'RATIFIED' then array['DISBURSEMENT_PENDING']::text[]
    when 'DISBURSEMENT_PENDING' then array['DISBURSED']::text[]
    when 'DISBURSED' then array['COMPLETED']::text[]
    when 'CURE_REQUIRED' then array['MILESTONE_ACTIVE','BACKER_REVIEW']::text[]
    when 'DISPUTED' then array['RESOLVED','CURE_REQUIRED']::text[]
    when 'RESOLVED' then array['BACKER_REVIEW']::text[]
    else array[]::text[]
    end;

    if not coalesce(p_target_status = any(v_allowed), false) then
    v_reason := format('Invalid transition from %s to %s.',v_current,p_target_status);
    insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'CAMPAIGN_TRANSITION_REJECTED','campaign',p_campaign_id,
    jsonb_build_object('from',v_current,'to',p_target_status,'reason',v_reason));
    return jsonb_build_object('ok',false,'message',v_reason);
    end if;

    begin
    update public.campaigns
    set status = p_target_status::public.campaign_status
    where id = p_campaign_id;

    insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'CAMPAIGN_STATUS_CHANGED','campaign',p_campaign_id,
    jsonb_build_object('from',v_current,'to',p_target_status));
    exception when others then
    get stacked diagnostics v_error = message_text;
    insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'CAMPAIGN_TRANSITION_FAILED','campaign',p_campaign_id,
    jsonb_build_object('from',v_current,'to',p_target_status,'reason',v_error));
    return jsonb_build_object('ok',false,'message','Campaign transition failed; no change was saved.');
    end;

    return jsonb_build_object('ok',true,'message',format('Campaign advanced to %s.',p_target_status));
    end;
    $function$
;
CREATE OR REPLACE FUNCTION civicraise_private.admin_select_bid(p_bid_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
    declare
    v_rfp_id uuid;
    v_advocate_id uuid;
    v_campaign_id uuid;
    v_bid_status text;
    v_rfp_status text;
    v_campaign_status public.campaign_status;
    v_verification_status text;
    v_contract_id uuid;
    v_reason text;
    v_error text;
    begin
    if auth.uid() is null or not civicraise_private.is_admin() then
    raise exception using errcode = '42501', message = 'Admin access required.';
    end if;

    select b.rfp_id,b.advocate_id,b.status,r.campaign_id,r.status
    into v_rfp_id,v_advocate_id,v_bid_status,v_campaign_id,v_rfp_status
    from public.bids b
    join public.rfps r on r.id = b.rfp_id
    where b.id = p_bid_id;

    if not found then
    v_reason := 'Bid not found.';
    insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'BID_SELECTION_REJECTED','bid',p_bid_id,
    jsonb_build_object('reason',v_reason));
    return jsonb_build_object('ok',false,'message',v_reason);
    end if;

    select status into v_campaign_status
    from public.campaigns where id = v_campaign_id for update;

    select status into v_rfp_status
    from public.rfps where id = v_rfp_id for update;

    select status into v_bid_status
    from public.bids where id = p_bid_id for update;

    if v_campaign_status is distinct from 'BID_REVIEW'::public.campaign_status then
    v_reason := format('Bids can only be awarded during BID_REVIEW (campaign is %s).',v_campaign_status);
    elsif v_rfp_status is distinct from 'OPEN' then
    v_reason := 'The RFP is not open for award.';
    elsif v_bid_status is distinct from 'SUBMITTED' then
    v_reason := 'Only submitted bids can be selected.';
    else
    select verification_status into v_verification_status
    from public.advocate_profiles where id = v_advocate_id for update;

    if v_verification_status is distinct from 'verified' then
    v_reason := 'Advocate must be verified before award.';
    end if;
    end if;

    if v_reason is not null then
    insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'BID_SELECTION_REJECTED','bid',p_bid_id,
    jsonb_build_object('campaign_id',v_campaign_id,'rfp_id',v_rfp_id,'reason',v_reason));
    return jsonb_build_object('ok',false,'message',v_reason);
    end if;

    begin
    update public.bids set status = 'SELECTED' where id = p_bid_id;
    update public.bids set status = 'REJECTED'
    where rfp_id = v_rfp_id and id <> p_bid_id;

    insert into public.contracts(rfp_id,advocate_id,status)
    values(v_rfp_id,v_advocate_id,'ACTIVE')
    returning id into v_contract_id;

    update public.rfps set status = 'AWARDED' where id = v_rfp_id;

    update public.campaigns set status = 'ADVOCATE_SELECTED' where id = v_campaign_id;
    insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'CAMPAIGN_STATUS_CHANGED','campaign',v_campaign_id,
    jsonb_build_object('from','BID_REVIEW','to','ADVOCATE_SELECTED','bid_id',p_bid_id));

    update public.campaigns set status = 'CONTRACT_ACTIVE' where id = v_campaign_id;
    insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'CAMPAIGN_STATUS_CHANGED','campaign',v_campaign_id,
    jsonb_build_object('from','ADVOCATE_SELECTED','to','CONTRACT_ACTIVE','bid_id',p_bid_id));

    insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'BID_SELECTED','bid',p_bid_id,
    jsonb_build_object('contract_id',v_contract_id,'campaign_id',v_campaign_id,'rfp_id',v_rfp_id));
    exception when others then
    get stacked diagnostics v_error = message_text;
    insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
    values(auth.uid(),'BID_SELECTION_FAILED','bid',p_bid_id,
    jsonb_build_object('campaign_id',v_campaign_id,'rfp_id',v_rfp_id,'reason',v_error));
    return jsonb_build_object('ok',false,'message','Bid award failed; the transaction was rolled back.');
    end;

    return jsonb_build_object(
    'ok',true,
    'message','Bid selected and test contract created.',
    'contract_id',v_contract_id
    );
    end;
    $function$
;
CREATE OR REPLACE FUNCTION civicraise_private.admin_set_milestone_due_at(p_milestone_id uuid, p_due_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
      declare
        v_campaign_id uuid;
    v_milestone_name text;
    v_previous_due_at timestamptz;
    begin
    if auth.uid() is null or not civicraise_private.is_admin() then
    raise exception using errcode = '42501', message = 'Admin access required.';
    end if;

    select campaign_id, name, due_at
    into v_campaign_id, v_milestone_name, v_previous_due_at
    from public.campaign_milestones
    where id = p_milestone_id
    for update;

    if not found then
    insert into public.audit_events(actor_id, event_type, entity_type, entity_id, payload)
    values (
    auth.uid(),
    'MILESTONE_DUE_DATE_REJECTED',
    'campaign_milestone',
    p_milestone_id,
    jsonb_build_object('reason', 'Milestone not found.')
    );
    return jsonb_build_object('ok', false, 'message', 'Milestone not found.');
    end if;

    if v_previous_due_at is not distinct from p_due_at then
    return jsonb_build_object('ok', true, 'message', 'No deadline change was needed.');
    end if;

    update public.campaign_milestones
    set due_at = p_due_at
    where id = p_milestone_id;

    insert into public.audit_events(actor_id, event_type, entity_type, entity_id, payload)
    values (
    auth.uid(),
    'MILESTONE_DUE_DATE_CHANGED',
    'campaign_milestone',
    p_milestone_id,
    jsonb_build_object(
    'campaign_id', v_campaign_id,
    'milestone', v_milestone_name,
    'from', v_previous_due_at,
    'to', p_due_at
    )
    );

    return jsonb_build_object('ok', true, 'message', 'Milestone deadline saved.');
    end;
    $function$
;
-- Link only a unique exact match from the historical transaction. Keep the
-- original created_at, amount and records; emit a new system reconciliation event.
with matches as (
  select p.id pledge_id, l.id ledger_id, p.campaign_id, p.amount_cents,
    count(*) over(partition by p.id) pledge_matches,
    count(*) over(partition by l.id) ledger_matches
  from public.pledges p join public.ledger_entries l
    on l.campaign_id=p.campaign_id and l.amount_cents=p.amount_cents
   and l.created_at=p.created_at and l.entry_type='TEST_PLEDGE'
   and l.reference_type='pledge' and l.reference_id is null
  where p.provider='mock' and not exists(select 1 from public.ledger_entries existing
    where existing.reference_id=p.id and existing.entry_type='TEST_PLEDGE')
), fixed as (
  update public.ledger_entries l set reference_id=m.pledge_id
  from matches m where l.id=m.ledger_id and m.pledge_matches=1 and m.ledger_matches=1
  returning l.id,l.campaign_id,l.reference_id,l.amount_cents
)
insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
select null,'LEGACY_PLEDGE_RECONCILED','pledge',reference_id,
  jsonb_build_object('ledger_id',id,'campaign_id',campaign_id,'amount_cents',amount_cents,'testMoneyOnly',true,'reason','Unique exact original ledger match; original entries preserved.')
from fixed;
notify pgrst,'reload schema';
