-- Remove legacy SECURITY DEFINER routines from the exposed Data API schema.
-- Preserve OIDs for policies and triggers, and preserve existing RPC names,
-- named arguments, defaults, return values and authorization checks.
-- No application records are changed; no real-money path is introduced.
revoke all on schema civicraise_private from public;
grant usage on schema civicraise_private to authenticated, anon;
-- Signed-out policies need only the boolean is_admin helper. No other private
-- routine may be executable by anonymous users.
revoke execute on all functions in schema civicraise_private from public, anon;

alter function public.touch_updated_at() set search_path = '';
revoke execute on function public.touch_updated_at() from public, anon, authenticated;

alter function public.admin_advance_campaign(uuid, text) set schema civicraise_private;
alter function civicraise_private.admin_advance_campaign(uuid, text) set search_path = '';
revoke all on function civicraise_private.admin_advance_campaign(uuid, text) from public, anon, authenticated;

grant execute on function civicraise_private.admin_advance_campaign(uuid, text) to authenticated;
create function public.admin_advance_campaign(p_campaign_id uuid, p_target_status text)
returns jsonb
language sql security invoker
set search_path = ''
as $$ select civicraise_private.admin_advance_campaign(p_campaign_id, p_target_status) $$;
revoke all on function public.admin_advance_campaign(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_advance_campaign(uuid, text) to authenticated;

alter function public.admin_review_campaign_proposal(uuid, text, text) set schema civicraise_private;
alter function civicraise_private.admin_review_campaign_proposal(uuid, text, text) set search_path = '';
revoke all on function civicraise_private.admin_review_campaign_proposal(uuid, text, text) from public, anon, authenticated;

grant execute on function civicraise_private.admin_review_campaign_proposal(uuid, text, text) to authenticated;
create function public.admin_review_campaign_proposal(p_proposal_id uuid, p_decision text, p_note text DEFAULT NULL::text)
returns jsonb
language sql security invoker
set search_path = ''
as $$ select civicraise_private.admin_review_campaign_proposal(p_proposal_id, p_decision, p_note) $$;
revoke all on function public.admin_review_campaign_proposal(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_review_campaign_proposal(uuid, text, text) to authenticated;

alter function public.admin_select_bid(uuid) set schema civicraise_private;
alter function civicraise_private.admin_select_bid(uuid) set search_path = '';
revoke all on function civicraise_private.admin_select_bid(uuid) from public, anon, authenticated;

grant execute on function civicraise_private.admin_select_bid(uuid) to authenticated;
create function public.admin_select_bid(p_bid_id uuid)
returns jsonb
language sql security invoker
set search_path = ''
as $$ select civicraise_private.admin_select_bid(p_bid_id) $$;
revoke all on function public.admin_select_bid(uuid) from public, anon, authenticated;
grant execute on function public.admin_select_bid(uuid) to authenticated;

alter function public.admin_set_milestone_due_at(uuid, timestamp with time zone) set schema civicraise_private;
alter function civicraise_private.admin_set_milestone_due_at(uuid, timestamp with time zone) set search_path = '';
revoke all on function civicraise_private.admin_set_milestone_due_at(uuid, timestamp with time zone) from public, anon, authenticated;

grant execute on function civicraise_private.admin_set_milestone_due_at(uuid, timestamp with time zone) to authenticated;
create function public.admin_set_milestone_due_at(p_milestone_id uuid, p_due_at timestamp with time zone)
returns jsonb
language sql security invoker
set search_path = ''
as $$ select civicraise_private.admin_set_milestone_due_at(p_milestone_id, p_due_at) $$;
revoke all on function public.admin_set_milestone_due_at(uuid, timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_set_milestone_due_at(uuid, timestamp with time zone) to authenticated;

alter function public.can_read_backer_deliverable(uuid) set schema civicraise_private;
alter function civicraise_private.can_read_backer_deliverable(uuid) set search_path = '';
revoke all on function civicraise_private.can_read_backer_deliverable(uuid) from public, anon, authenticated;

grant execute on function civicraise_private.can_read_backer_deliverable(uuid) to authenticated;
create function public.can_read_backer_deliverable(p_deliverable_id uuid)
returns boolean
language sql stable security invoker
set search_path = ''
as $$ select civicraise_private.can_read_backer_deliverable(p_deliverable_id) $$;
revoke all on function public.can_read_backer_deliverable(uuid) from public, anon, authenticated;
grant execute on function public.can_read_backer_deliverable(uuid) to authenticated;

alter function public.get_campaign_event_rsvp_counts(uuid[]) set schema civicraise_private;
alter function civicraise_private.get_campaign_event_rsvp_counts(uuid[]) set search_path = '';
revoke all on function civicraise_private.get_campaign_event_rsvp_counts(uuid[]) from public, anon, authenticated;

grant execute on function civicraise_private.get_campaign_event_rsvp_counts(uuid[]) to authenticated;
create function public.get_campaign_event_rsvp_counts(p_event_ids uuid[])
returns TABLE(event_id uuid, attendee_count bigint)
language sql stable security invoker
set search_path = ''
as $$ select * from civicraise_private.get_campaign_event_rsvp_counts(p_event_ids) $$;
revoke all on function public.get_campaign_event_rsvp_counts(uuid[]) from public, anon, authenticated;
grant execute on function public.get_campaign_event_rsvp_counts(uuid[]) to authenticated;

alter function public.get_campaign_follower_count(uuid) set schema civicraise_private;
alter function civicraise_private.get_campaign_follower_count(uuid) set search_path = '';
revoke all on function civicraise_private.get_campaign_follower_count(uuid) from public, anon, authenticated;

grant execute on function civicraise_private.get_campaign_follower_count(uuid) to authenticated;
create function public.get_campaign_follower_count(p_campaign_id uuid)
returns bigint
language sql stable security invoker
set search_path = ''
as $$ select civicraise_private.get_campaign_follower_count(p_campaign_id) $$;
revoke all on function public.get_campaign_follower_count(uuid) from public, anon, authenticated;
grant execute on function public.get_campaign_follower_count(uuid) to authenticated;

alter function public.handle_new_user() set schema civicraise_private;
alter function civicraise_private.handle_new_user() set search_path = '';
revoke all on function civicraise_private.handle_new_user() from public, anon, authenticated;

alter function public.is_admin() set schema civicraise_private;
alter function civicraise_private.is_admin() set search_path = '';
revoke all on function civicraise_private.is_admin() from public, anon, authenticated;

grant execute on function civicraise_private.is_admin() to anon, authenticated;
create function public.is_admin()
returns boolean
language sql stable security invoker
set search_path = ''
as $$ select civicraise_private.is_admin() $$;
revoke all on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

alter function public.log_audit(text, text, uuid, jsonb) set schema civicraise_private;
alter function civicraise_private.log_audit(text, text, uuid, jsonb) set search_path = '';
revoke all on function civicraise_private.log_audit(text, text, uuid, jsonb) from public, anon, authenticated;

grant execute on function civicraise_private.log_audit(text, text, uuid, jsonb) to authenticated;
create function public.log_audit(p_event text, p_entity_type text, p_entity_id uuid, p_payload jsonb DEFAULT '{}'::jsonb)
returns void
language sql security invoker
set search_path = ''
as $$ select civicraise_private.log_audit(p_event, p_entity_type, p_entity_id, p_payload) $$;
revoke all on function public.log_audit(text, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.log_audit(text, text, uuid, jsonb) to authenticated;

alter function public.prevent_profile_role_change() set schema civicraise_private;
alter function civicraise_private.prevent_profile_role_change() set search_path = '';
revoke all on function civicraise_private.prevent_profile_role_change() from public, anon, authenticated;

alter function public.record_test_pledge(uuid, uuid, bigint, text) set schema civicraise_private;
alter function civicraise_private.record_test_pledge(uuid, uuid, bigint, text) set search_path = '';
revoke all on function civicraise_private.record_test_pledge(uuid, uuid, bigint, text) from public, anon, authenticated;

grant execute on function civicraise_private.record_test_pledge(uuid, uuid, bigint, text) to authenticated;
create function public.record_test_pledge(p_campaign_id uuid, p_user_id uuid, p_amount_cents bigint, p_reference text)
returns jsonb
language sql security invoker
set search_path = ''
as $$ select civicraise_private.record_test_pledge(p_campaign_id, p_user_id, p_amount_cents, p_reference) $$;
revoke all on function public.record_test_pledge(uuid, uuid, bigint, text) from public, anon, authenticated;
grant execute on function public.record_test_pledge(uuid, uuid, bigint, text) to authenticated;

-- Anonymous requests must not evaluate an authenticated-only policy helper.
alter policy "campaign backers can read deliverables" on public.deliverables to authenticated;

-- Aggregate helpers are safe for visible campaigns; don't expose private
-- draft/under-review engagement statistics through a guessed ID.
create or replace function civicraise_private.get_campaign_follower_count(p_campaign_id uuid)
returns bigint language sql stable security definer set search_path = ''
as $$
  select count(*) from public.campaign_follows f
  join public.campaigns c on c.id=f.campaign_id
  where f.campaign_id=p_campaign_id and auth.uid() is not null
    and (c.status not in ('DRAFT','UNDER_REVIEW') or civicraise_private.is_admin());
$$;

create or replace function civicraise_private.get_campaign_event_rsvp_counts(p_event_ids uuid[])
returns table(event_id uuid, attendee_count bigint)
language sql stable security definer set search_path = ''
as $$
  select e.id, count(r.user_id)
  from public.campaign_events e
  join public.campaigns c on c.id=e.campaign_id
  left join public.campaign_event_rsvps r on r.event_id=e.id
  where e.id=any(p_event_ids) and auth.uid() is not null
    and (c.status not in ('DRAFT','UNDER_REVIEW') or civicraise_private.is_admin())
  group by e.id;
$$;

-- Preserve existing service_role access in hosted Supabase. The minimal CI
-- database intentionally doesn't define service_role.
do $$
begin
  if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
    grant usage on schema civicraise_private to service_role;
    grant execute on function public.admin_advance_campaign(uuid, text) to service_role;
    grant execute on function public.admin_review_campaign_proposal(uuid, text, text) to service_role;
    grant execute on function public.admin_select_bid(uuid) to service_role;
    grant execute on function public.admin_set_milestone_due_at(uuid, timestamp with time zone) to service_role;
    grant execute on function public.can_read_backer_deliverable(uuid) to service_role;
    grant execute on function public.get_campaign_event_rsvp_counts(uuid[]) to service_role;
    grant execute on function public.get_campaign_follower_count(uuid) to service_role;
    grant execute on function public.is_admin() to service_role;
    grant execute on function public.log_audit(text, text, uuid, jsonb) to service_role;
    grant execute on function public.record_test_pledge(uuid, uuid, bigint, text) to service_role;
  end if;
end;
$$;
notify pgrst, 'reload schema';
