-- Existing ownership, amount, registration and workflow checks still apply.
-- Limit new submissions only. Awarding a bid after the deadline stays possible.

create policy "bid submission window" on public.bids
  as restrictive for insert to authenticated
  with check (exists (
    select 1 from public.rfps r where r.id = bids.rfp_id
      and (r.deadline is null or r.deadline > statement_timestamp())
  ));

-- Child-side lookup indexes for existing foreign keys.
create index if not exists cr_audit_events_actor_id_idx on public.audit_events (actor_id);
create index if not exists cr_bids_advocate_id_idx on public.bids (advocate_id);
create index if not exists cr_campaign_event_rsvps_user_id_idx on public.campaign_event_rsvps (user_id);
create index if not exists cr_campaign_events_created_by_idx on public.campaign_events (created_by);
create index if not exists cr_campaign_follows_user_id_idx on public.campaign_follows (user_id);
create index if not exists cr_campaign_milestones_campaign_id_idx on public.campaign_milestones (campaign_id);
create index if not exists cr_campaign_proposals_campaign_id_idx on public.campaign_proposals (campaign_id);
create index if not exists cr_campaign_update_reads_user_id_idx on public.campaign_update_reads (user_id);
create index if not exists cr_campaign_updates_author_id_idx on public.campaign_updates (author_id);
create index if not exists cr_campaign_updates_milestone_id_idx on public.campaign_updates (milestone_id);
create index if not exists cr_contracts_advocate_id_idx on public.contracts (advocate_id);
create index if not exists cr_deliverables_contract_id_idx on public.deliverables (contract_id);
create index if not exists cr_deliverables_milestone_id_idx on public.deliverables (milestone_id);
create index if not exists cr_disputes_deliverable_id_idx on public.disputes (deliverable_id);
create index if not exists cr_disputes_raised_by_idx on public.disputes (raised_by);
create index if not exists cr_disputes_resolved_by_idx on public.disputes (resolved_by);
create index if not exists cr_ledger_entries_campaign_id_idx on public.ledger_entries (campaign_id);
create index if not exists cr_pledges_campaign_id_idx on public.pledges (campaign_id);
create index if not exists cr_ratification_ballots_deliverable_id_idx on public.ratification_ballots (deliverable_id);
create index if not exists cr_ratification_votes_user_id_idx on public.ratification_votes (user_id);
create index if not exists cr_rfps_campaign_id_idx on public.rfps (campaign_id);
