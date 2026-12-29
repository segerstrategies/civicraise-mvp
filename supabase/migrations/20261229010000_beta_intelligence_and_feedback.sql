-- Additive beta functionality. No production data backfill, billing, outreach, or role grants.
create table public.legislative_watchlist (
 user_id uuid not null references public.profiles(id) on delete cascade,
 bill_id text not null check (bill_id ~ '^1[0-9]{2}/(hr|s|hjres|sjres|hconres|sconres|hres|sres)/[1-9][0-9]{0,6}$'),
 title text not null check (length(title) between 1 and 2000),
 last_seen_date text not null default '' check (last_seen_date = '' or last_seen_date ~ '^\d{4}-\d{2}-\d{2}$'),
 last_seen_action text not null default '' check (length(last_seen_action)<=10000),
 created_at timestamptz not null default now(),
 primary key(user_id,bill_id)
);
alter table public.legislative_watchlist enable row level security;
revoke all on public.legislative_watchlist from public,anon,authenticated;
grant select,insert,delete on public.legislative_watchlist to authenticated;
grant update(title,last_seen_date,last_seen_action) on public.legislative_watchlist to authenticated;
create policy "watch own read" on public.legislative_watchlist for select to authenticated using (user_id=(select auth.uid()));
create policy "watch own insert" on public.legislative_watchlist for insert to authenticated with check (user_id=(select auth.uid()));
create policy "watch own update" on public.legislative_watchlist for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "watch own delete" on public.legislative_watchlist for delete to authenticated using (user_id=(select auth.uid()));

create table public.beta_feedback (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 category text not null check (category in ('bug','idea','usability','positive')),
 area text not null check (area in ('Legislation','Campaigns','Dashboard','Lobbyist','Sign in','Mobile','Other')),
 note text not null check (length(trim(note)) between 10 and 2000),
 status text not null default 'new' check (status in ('new','reviewing','resolved')),
 created_at timestamptz not null default now()
);
create index beta_feedback_user_idx on public.beta_feedback(user_id);
create index beta_feedback_created_idx on public.beta_feedback(created_at desc);
alter table public.beta_feedback enable row level security;
revoke all on public.beta_feedback from public,anon,authenticated;
grant select on public.beta_feedback to authenticated;
grant insert(user_id,category,area,note) on public.beta_feedback to authenticated;
grant update(status) on public.beta_feedback to authenticated;
create policy "feedback self or admin read" on public.beta_feedback for select to authenticated using (user_id=(select auth.uid()) or (civicraise_private.is_admin() and auth.jwt()->>'aal'='aal2'));
create policy "feedback self insert" on public.beta_feedback for insert to authenticated with check (user_id=(select auth.uid()) and status='new');
create policy "feedback admin triage" on public.beta_feedback for update to authenticated using (civicraise_private.is_admin() and auth.jwt()->>'aal'='aal2') with check (civicraise_private.is_admin() and auth.jwt()->>'aal'='aal2');

-- Daily synthetic run observations, written only by the matching registered demo persona.
create table public.demo_daily_notes (
 user_id uuid not null references public.demo_personas(user_id) on delete cascade,
 run_day date not null,
 cohort text not null check(cohort in ('constituents','lobbyist')),
 actions jsonb not null check(jsonb_typeof(actions)='object' and pg_column_size(actions)<4096),
 outcome text not null check(outcome in ('completed','blocked')),
 note text not null check(length(note) between 1 and 1000),
 created_at timestamptz not null default now(),
 primary key(user_id,run_day)
);
alter table public.demo_daily_notes enable row level security;
revoke all on public.demo_daily_notes from public,anon,authenticated;
grant select,insert,update on public.demo_daily_notes to authenticated;
create policy "demo note self or admin" on public.demo_daily_notes for select to authenticated using(user_id=(select auth.uid()) or civicraise_private.is_admin());
create policy "demo note own insert" on public.demo_daily_notes for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.demo_personas p where p.user_id=auth.uid() and ((p.affiliation='Lobbyist' and cohort='lobbyist') or (p.affiliation<>'Lobbyist' and cohort='constituents'))));
create policy "demo note own update" on public.demo_daily_notes for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()) and exists(select 1 from public.demo_personas p where p.user_id=auth.uid() and ((p.affiliation='Lobbyist' and cohort='lobbyist') or (p.affiliation<>'Lobbyist' and cohort='constituents'))));

-- Optional invitation-only mode is OFF by default; no new invitation is sent.
-- Owner turns it on only after adding invitees and completing actual OAuth/email tests.
create table public.beta_registration_settings (singleton boolean primary key default true check(singleton), invite_only boolean not null default false);
insert into public.beta_registration_settings(singleton) values(true);
create table public.beta_invites (email text primary key check(length(email) between 3 and 254 and email=lower(trim(email)) and position('@' in email)>1), created_at timestamptz not null default now());
alter table public.beta_registration_settings enable row level security;
alter table public.beta_invites enable row level security;
revoke all on public.beta_invites,public.beta_registration_settings from public,anon,authenticated;
grant select,insert,delete on public.beta_invites to authenticated;
grant select on public.beta_registration_settings to authenticated;
grant update(invite_only) on public.beta_registration_settings to authenticated;
create policy "mfa admin invite management" on public.beta_invites for all to authenticated using(civicraise_private.is_admin() and auth.jwt()->>'aal'='aal2') with check(civicraise_private.is_admin() and auth.jwt()->>'aal'='aal2');
create policy "mfa admin settings read" on public.beta_registration_settings for select to authenticated using(civicraise_private.is_admin() and auth.jwt()->>'aal'='aal2');
create policy "mfa admin settings update" on public.beta_registration_settings for update to authenticated using(civicraise_private.is_admin() and auth.jwt()->>'aal'='aal2') with check(civicraise_private.is_admin() and auth.jwt()->>'aal'='aal2');
create function civicraise_private.enforce_beta_invite() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.beta_registration_settings where singleton and invite_only)
 and not exists(select 1 from public.beta_invites where email=lower(trim(new.email))) then
  raise exception using errcode='42501',message='Invitation required for new beta registrations.';
 end if;
 return new;
end $$;
revoke all on function civicraise_private.enforce_beta_invite() from public,anon,authenticated;
create trigger civicraise_beta_invite before insert on auth.users for each row execute function civicraise_private.enforce_beta_invite();
notify pgrst, 'reload schema';

-- Scoped in-platform messaging: only a constituent who has pledged to a
-- campaign and its selected, verified contracted lobbyist may converse.
-- Isolate synthetic accounts from real accounts even when the campaign overlaps.
create function civicraise_private.message_contacts()
returns table(contact_id uuid,campaign_id uuid,campaign_title text,contact_name text)
language sql stable security definer set search_path='' as $$
 select distinct case when c.advocate_id=auth.uid() then p.user_id else c.advocate_id end,
 r.campaign_id, ca.title, case when position('@' in coalesce(pr.full_name,''))>0 then 'Campaign participant' else pr.full_name end
 from public.contracts c
 join public.rfps r on r.id=c.rfp_id
 join public.campaigns ca on ca.id=r.campaign_id
 join public.pledges p on p.campaign_id=r.campaign_id and p.provider='mock'
 join public.advocate_profiles ap on ap.id=c.advocate_id and ap.verification_status='verified'
 join public.profiles pr on pr.id=case when c.advocate_id=auth.uid() then p.user_id else c.advocate_id end
 where auth.uid() is not null and (c.advocate_id=auth.uid() or p.user_id=auth.uid())
 and p.user_id<>c.advocate_id
 and (exists(select 1 from public.demo_personas d where d.user_id=c.advocate_id)
      =exists(select 1 from public.demo_personas d where d.user_id=p.user_id))
 and (not exists(select 1 from public.demo_personas d where d.user_id=auth.uid()) or (ca.slug like 'demo-simulation-%' and ca.title like 'DEMO — %'));
$$;
revoke all on function civicraise_private.message_contacts() from public,anon,authenticated;
grant execute on function civicraise_private.message_contacts() to authenticated;
create function public.civicraise_message_contacts()
returns table(contact_id uuid,campaign_id uuid,campaign_title text,contact_name text)
language sql stable security invoker set search_path='' as $$select * from civicraise_private.message_contacts()$$;
revoke all on function public.civicraise_message_contacts() from public,anon,authenticated;
grant execute on function public.civicraise_message_contacts() to authenticated;

create table public.campaign_messages (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns(id) on delete cascade,
 sender_id uuid not null references public.profiles(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 body text not null check(length(trim(body)) between 1 and 2000),
 created_at timestamptz not null default now(),
 check(sender_id<>recipient_id)
);
create index campaign_messages_sender_idx on public.campaign_messages(sender_id,created_at desc);
create index campaign_messages_recipient_idx on public.campaign_messages(recipient_id,created_at desc);
alter table public.campaign_messages enable row level security;
revoke all on public.campaign_messages from public,anon,authenticated;
grant select on public.campaign_messages to authenticated;
grant insert(campaign_id,sender_id,recipient_id,body) on public.campaign_messages to authenticated;
create policy "message participants read" on public.campaign_messages for select to authenticated using((select auth.uid()) in (sender_id,recipient_id));
create policy "message eligible contact" on public.campaign_messages for insert to authenticated with check(sender_id=(select auth.uid()) and exists(select 1 from civicraise_private.message_contacts() c where c.contact_id=recipient_id and c.campaign_id=campaign_messages.campaign_id));

-- Serialize each sender's daily message allowance. Immutable sent messages are capped at 20/day.
create function civicraise_private.limit_campaign_messages() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.sender_id::text,1));
 if (select count(*) from public.campaign_messages where sender_id=new.sender_id and created_at>=now()-interval '24 hours')>=20 then
 raise exception using errcode='23514',message='Daily message limit reached.';end if;
 return new;
end $$;
revoke all on function civicraise_private.limit_campaign_messages() from public,anon,authenticated;
create trigger campaign_message_rate_limit before insert on public.campaign_messages for each row execute function civicraise_private.limit_campaign_messages();
notify pgrst,'reload schema';
