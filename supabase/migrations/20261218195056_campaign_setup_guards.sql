-- Check setup at the database boundary, including direct status updates.
-- Existing campaigns are unchanged; this applies only to future transitions.
create function public.require_complete_campaign_setup()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (old.status = 'DRAFT' and new.status = 'UNDER_REVIEW')
     or (old.status = 'UNDER_REVIEW' and new.status = 'PUBLISHED') then
    if new.goal_cents <= 0
       or (select count(*) from public.rfps where campaign_id = new.id and status = 'OPEN' and budget_cents between 1 and new.goal_cents) <> 1
       or (select count(*) from public.campaign_milestones where campaign_id = new.id) = 0
       or exists (select 1 from public.campaign_milestones where campaign_id = new.id and amount_cents <= 0)
       or (select coalesce(sum(amount_cents), 0) from public.campaign_milestones where campaign_id = new.id) <> new.goal_cents then
      raise exception 'Campaign requires one open RFP and positive milestones totaling its funding goal.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.require_complete_campaign_setup() from public, anon, authenticated;

create trigger require_complete_campaign_setup
before update of status on public.campaigns
for each row execute function public.require_complete_campaign_setup();
