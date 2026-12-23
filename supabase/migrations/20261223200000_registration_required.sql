-- The MVP is registration-only, including demo data. Preserve all existing authenticated
-- ownership and role policies. The public health check can still query campaigns (zero rows).
create policy "registration required" on public.advocate_profiles as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.audit_events as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.bids as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.campaign_event_rsvps as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.campaign_events as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.campaign_follows as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.campaign_milestones as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.campaign_proposals as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.campaign_update_reads as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.campaign_updates as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.campaigns as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.contracts as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.deliverables as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.demo_personas as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.disputes as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.ledger_entries as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.legislation_items as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.legislation_stances as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.pledges as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.profiles as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.ratification_ballots as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.ratification_votes as restrictive for all to anon using (false) with check (false);
create policy "registration required" on public.rfps as restrictive for all to anon using (false) with check (false);

-- Prevent Supabase anonymous sign-ins from acquiring the authenticated role,
-- even if anonymous sign-ins are accidentally enabled in the project settings.
create function civicraise_private.reject_guest_registration()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.is_anonymous is true then
    raise exception using errcode='42501', message='CivicRaise requires a registered account.';
  end if;
  return new;
end;
$$;
revoke all on function civicraise_private.reject_guest_registration() from public, anon, authenticated;
create trigger civicraise_registration_required before insert on auth.users
for each row execute function civicraise_private.reject_guest_registration();
notify pgrst, 'reload schema';
