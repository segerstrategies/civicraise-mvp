-- New campaign goals are at least $5,000. Existing goals and pledges are not rewritten.
create or replace function public.enforce_campaign_goal_floor()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.goal_cents is not distinct from old.goal_cents then return new; end if;
  end if;
  if new.goal_cents < 500000 then
    raise exception using errcode = '23514', message = 'New campaign fundraising goals must be at least $5,000.';
  end if;
  return new;
end $$;
revoke all on function public.enforce_campaign_goal_floor() from public, anon, authenticated;
create trigger campaign_goal_floor before insert or update of goal_cents on public.campaigns
for each row execute function public.enforce_campaign_goal_floor();

create or replace function public.enforce_proposal_goal_floor()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.proposed_goal_cents is not distinct from old.proposed_goal_cents then return new; end if;
  end if;
  if new.proposed_goal_cents < 500000 then
    raise exception using errcode = '23514', message = 'Proposed fundraising goals must be at least $5,000.';
  end if;
  return new;
end $$;
revoke all on function public.enforce_proposal_goal_floor() from public, anon, authenticated;
create trigger proposal_goal_floor before insert or update of proposed_goal_cents on public.campaign_proposals
for each row execute function public.enforce_proposal_goal_floor();

-- Repair outstanding fictional tester proposals produced by the older demo runner.
-- Do not alter genuine submissions or already reviewed campaign history.
update public.campaign_proposals cp
set proposed_goal_cents = 500000
where cp.status = 'SUBMITTED'
  and cp.proposed_goal_cents < 500000
  and cp.title like 'DEMO — %'
  and exists (select 1 from public.demo_personas dp where dp.user_id = cp.submitted_by);


-- A voter can read both boards; they can post only to their saved side.
-- Curated records use legacy position keys; resolve only the exact Congress/type/number.
create or replace function public.is_discussion_voter()
returns boolean language sql stable security invoker set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'citizen'
  ) and not exists (select 1 from public.advocate_profiles a where a.id = auth.uid());
$$;
revoke all on function public.is_discussion_voter() from public, anon;
grant execute on function public.is_discussion_voter() to authenticated;

create or replace function public.can_post_bill_discussion(p_bill_id text, p_side text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select public.is_discussion_voter() and p_side in ('SUPPORT','OPPOSE') and
    p_bill_id ~ '^1[0-9]{2}/(hr|s|hjres|sjres|hconres|sconres|hres|sres)/[1-9][0-9]{0,6}$'
    and exists (
      select 1 from public.legislation_stances s
      where s.user_id = auth.uid() and s.stance = p_side and (
        s.bill_code = upper(p_bill_id)
        or exists (
          select 1 from public.legislation_items l where l.published and l.bill_code = s.bill_code
            and l.source_url ~* (
              '^https://(www[.])?congress[.]gov/bill/' || split_part(p_bill_id,'/',1) ||
              '(st|nd|rd|th)-congress/' ||
              case split_part(p_bill_id,'/',2)
                when 'hr' then 'house-bill' when 's' then 'senate-bill'
                when 'hjres' then 'house-joint-resolution' when 'sjres' then 'senate-joint-resolution'
                when 'hconres' then 'house-concurrent-resolution' when 'sconres' then 'senate-concurrent-resolution'
                when 'hres' then 'house-resolution' when 'sres' then 'senate-resolution'
              end || '/' || split_part(p_bill_id,'/',3) || '(/|[?#]|$)'
            )
        )
      )
    );
$$;
revoke all on function public.can_post_bill_discussion(text,text) from public, anon;
grant execute on function public.can_post_bill_discussion(text,text) to authenticated;

create table public.bill_discussion_posts (
  id uuid primary key default gen_random_uuid(),
  bill_id text not null check (bill_id ~ '^1[0-9]{2}/(hr|s|hjres|sjres|hconres|sconres|hres|sres)/[1-9][0-9]{0,6}$'),
  side text not null check (side in ('SUPPORT','OPPOSE')),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);
create index bill_discussion_board_idx on public.bill_discussion_posts (bill_id,side,created_at desc) where hidden_at is null;
alter table public.bill_discussion_posts enable row level security;
revoke all on public.bill_discussion_posts from anon,authenticated;
grant select,delete on public.bill_discussion_posts to authenticated;
grant insert (bill_id,side,author_id,body), update (hidden_at) on public.bill_discussion_posts to authenticated;
create policy discussion_read on public.bill_discussion_posts for select to authenticated
using ((public.is_discussion_voter() and (hidden_at is null or author_id=auth.uid())) or public.is_admin());
create policy discussion_post on public.bill_discussion_posts for insert to authenticated
with check (author_id=auth.uid() and hidden_at is null and public.can_post_bill_discussion(bill_id,side));
create policy discussion_delete on public.bill_discussion_posts for delete to authenticated
using (author_id=auth.uid() and public.is_discussion_voter());
create policy discussion_moderate on public.bill_discussion_posts for update to authenticated
using (public.is_admin()) with check (public.is_admin());

create table public.bill_discussion_reports (
  post_id uuid not null references public.bill_discussion_posts(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,reporter_id)
);
alter table public.bill_discussion_reports enable row level security;
revoke all on public.bill_discussion_reports from anon,authenticated;
grant select on public.bill_discussion_reports to authenticated;
grant insert(post_id,reporter_id) on public.bill_discussion_reports to authenticated;
create policy discussion_report_read on public.bill_discussion_reports for select to authenticated
using (reporter_id=auth.uid() or public.is_admin());
create policy discussion_report_create on public.bill_discussion_reports for insert to authenticated
with check (reporter_id=auth.uid() and public.is_discussion_voter() and exists (
  select 1 from public.bill_discussion_posts p where p.id=post_id and p.hidden_at is null and p.author_id<>auth.uid()
));

-- Fixed contextual inventory. Both sides are equally accessible; no targeting by
-- voter identity, personal stance, district, age, or browsing history.
create table public.bill_sponsor_placements (
  id uuid primary key default gen_random_uuid(),
  bill_id text not null check (bill_id ~ '^1[0-9]{2}/(hr|s|hjres|sjres|hconres|sconres|hres|sres)/[1-9][0-9]{0,6}$'),
  side text not null check (side in ('SUPPORT','OPPOSE')),
  sponsor text not null check (length(btrim(sponsor)) between 2 and 120),
  headline text not null check (length(btrim(headline)) between 2 and 160),
  body text not null check (length(btrim(body)) between 1 and 1000),
  destination_url text not null check (destination_url ~* '^https://[^[:space:]]+$' and length(destination_url)<=2000),
  is_active boolean not null default false,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null check (ends_at>starts_at),
  created_at timestamptz not null default now()
);
create index bill_sponsor_active_idx on public.bill_sponsor_placements (bill_id,side,starts_at,ends_at) where is_active;
alter table public.bill_sponsor_placements enable row level security;
revoke all on public.bill_sponsor_placements from anon,authenticated;
grant select,insert,update,delete on public.bill_sponsor_placements to authenticated;
create policy sponsor_read on public.bill_sponsor_placements for select to authenticated
using (public.is_admin() or (public.is_discussion_voter() and is_active and now()>=starts_at and now()<ends_at));
create policy sponsor_admin on public.bill_sponsor_placements for all to authenticated
using (public.is_admin()) with check (public.is_admin());
