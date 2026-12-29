begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000091', 'setup-admin@example.invalid');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000091';
insert into public.campaigns (id, slug, title, status, goal_cents)
values ('00000000-0000-0000-0000-000000000092', 'guard-setup-test', 'Setup guard test', 'DRAFT', 500000);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000091', true);
do $$
declare result jsonb;
begin
  result := public.admin_advance_campaign('00000000-0000-0000-0000-000000000092', 'UNDER_REVIEW');
  if result->>'ok' <> 'false' or (select status::text from public.campaigns where id = '00000000-0000-0000-0000-000000000092') <> 'DRAFT' then
    raise exception 'Incomplete draft was allowed through RPC: %', result;
  end if;
  begin
    update public.campaigns set status = 'UNDER_REVIEW' where id = '00000000-0000-0000-0000-000000000092';
    raise exception 'Direct status update bypassed setup guard';
  exception when raise_exception then
    if sqlerrm = 'Direct status update bypassed setup guard' then raise; end if;
  end;
end $$;
insert into public.rfps (slug, campaign_id, title, budget_cents, status)
values ('guard-setup-rfp', '00000000-0000-0000-0000-000000000092', 'Setup RFP', 500000, 'OPEN');
insert into public.campaign_milestones (campaign_id, name, amount_cents, sequence)
values ('00000000-0000-0000-0000-000000000092', 'Partial milestone', 250000, 1);
do $$
declare result jsonb;
begin
  result := public.admin_advance_campaign('00000000-0000-0000-0000-000000000092', 'UNDER_REVIEW');
  if result->>'ok' <> 'false' then raise exception 'Partial milestone total was accepted: %', result; end if;
end $$;
update public.campaign_milestones set amount_cents = 500000 where campaign_id = '00000000-0000-0000-0000-000000000092';
do $$
declare result jsonb;
begin
  result := public.admin_advance_campaign('00000000-0000-0000-0000-000000000092', 'UNDER_REVIEW');
  if result->>'ok' <> 'true' then raise exception 'Complete draft was rejected: %', result; end if;
  result := public.admin_advance_campaign('00000000-0000-0000-0000-000000000092', 'PUBLISHED');
  if result->>'ok' <> 'true' then raise exception 'Complete campaign could not be published: %', result; end if;
end $$;
rollback;
