-- Reconcile the legacy H.R. 5602 test record only when all historical evidence
-- agrees: one approved first milestone, no other deliverables or disputes,
-- no real-money pledges or disbursements, and an active contract.
do $$
declare cid uuid; did uuid; bid uuid;
begin
 select c.id into cid from public.campaigns c
 where c.slug='hr-5602' and c.status='DISBURSEMENT_PENDING'
 for update;
 if not found then return; end if;
 select d.id,b.id into did,bid
 from public.deliverables d
 join public.contracts ct on ct.id=d.contract_id
 join public.rfps r on r.id=ct.rfp_id
 join public.campaign_milestones m on m.id=d.milestone_id
 join public.ratification_ballots b on b.deliverable_id=d.id
 where r.campaign_id=cid and ct.status='ACTIVE' and m.campaign_id=cid and m.sequence=1
 and b.campaign_id=cid and b.status='RATIFIED' and d.status='SUBMITTED'
 and (select count(*) from public.campaign_milestones where campaign_id=cid)=3
 and (select count(*) from public.contracts ct2 join public.rfps r2 on r2.id=ct2.rfp_id where r2.campaign_id=cid)=1
 and (select count(*) from public.ratification_ballots where campaign_id=cid)=1
 and (select count(*) from public.deliverables where contract_id=ct.id)=1
 and not exists(select 1 from public.disputes where deliverable_id=d.id and status='OPEN')
 and not exists(select 1 from public.pledges where campaign_id=cid and provider<>'mock')
 and (select count(*) from public.ledger_entries where campaign_id=cid and entry_type='RATIFICATION_APPROVED')=1
 and not exists(select 1 from public.ledger_entries where campaign_id=cid and (entry_type ilike '%DISBURS%' or amount_cents<0))
 and (select coalesce(sum(amount_cents),0) from public.pledges where campaign_id=cid and provider='mock')>0
 and (select coalesce(sum(v.pledged_cents),0) from public.ratification_votes v where v.ballot_id=b.id)*100
   >= b.quorum_percent*(select coalesce(sum(amount_cents),0) from public.pledges where campaign_id=cid and provider='mock')
 and (select coalesce(sum(v.pledged_cents),0) from public.ratification_votes v where v.ballot_id=b.id and approve)*100
   >= b.approval_percent*(select coalesce(sum(v.pledged_cents),0) from public.ratification_votes v where v.ballot_id=b.id)
 for update of d,b;
 if not found then
   raise exception 'Legacy H.R. 5602 evidence does not meet reconciliation guards; no change made.';
 end if;
 update public.deliverables set status='ACCEPTED' where id=did;
 update public.campaigns set status='MILESTONE_ACTIVE' where id=cid;
 insert into public.audit_events(actor_id,event_type,entity_type,entity_id,payload)
 values(null,'LEGACY_MILESTONE_RECONCILED','campaign',cid,
   jsonb_build_object('from','DISBURSEMENT_PENDING','to','MILESTONE_ACTIVE','deliverable_id',did,'ballot_id',bid,'deliverable_from','SUBMITTED','deliverable_to','ACCEPTED','reason','Existing first milestone ratification verified; remaining milestones not yet submitted.','testMoneyOnly',true));
end $$;
