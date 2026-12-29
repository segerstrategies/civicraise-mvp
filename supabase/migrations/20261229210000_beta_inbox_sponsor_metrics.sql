-- Additive beta; no billing or political targeting.
alter table public.bill_discussion_posts add column reply_to uuid references public.bill_discussion_posts(id) on delete set null;
grant insert(reply_to) on public.bill_discussion_posts to authenticated;
create index bill_discussion_reply_idx on public.bill_discussion_posts(reply_to) where reply_to is not null;
create index bill_discussion_author_idx on public.bill_discussion_posts(author_id,created_at desc);
create function public.validate_bill_discussion_reply() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.reply_to is not null and not exists(select 1 from public.bill_discussion_posts p where p.id=new.reply_to and p.bill_id=new.bill_id and p.side=new.side and p.hidden_at is null and p.author_id<>new.author_id) then
  raise exception using errcode='23514',message='Reply must reference another visible message on the same board.';
 end if;
 return new;
end $$;
revoke all on function public.validate_bill_discussion_reply() from public,anon,authenticated;
create trigger validate_bill_discussion_reply before insert on public.bill_discussion_posts for each row execute function public.validate_bill_discussion_reply();
create table public.bill_sponsor_quotes(placement_id uuid primary key references public.bill_sponsor_placements(id) on delete cascade,price_cents bigint not null check(price_cents between 0 and 100000000));
alter table public.bill_sponsor_quotes enable row level security;
revoke all on public.bill_sponsor_quotes from public,anon,authenticated;
grant select,insert,update on public.bill_sponsor_quotes to authenticated;
create policy sponsor_quote_admin on public.bill_sponsor_quotes for all to authenticated using(public.is_admin() and auth.jwt()->>'aal'='aal2') with check(public.is_admin() and auth.jwt()->>'aal'='aal2');
create table public.bill_sponsor_daily_stats(placement_id uuid not null references public.bill_sponsor_placements(id) on delete cascade,day date not null,impressions bigint not null default 0 check(impressions>=0),clicks bigint not null default 0 check(clicks>=0),primary key(placement_id,day));
alter table public.bill_sponsor_daily_stats enable row level security;
revoke all on public.bill_sponsor_daily_stats from public,anon,authenticated;
grant select on public.bill_sponsor_daily_stats to authenticated;
create policy sponsor_stats_admin on public.bill_sponsor_daily_stats for select to authenticated using(public.is_admin() and auth.jwt()->>'aal'='aal2');
create function civicraise_private.record_sponsor_event(p_placement uuid,p_kind text) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_kind is null or p_kind not in ('impression','click') or not public.is_discussion_voter() or exists(select 1 from public.demo_personas where user_id=auth.uid()) then return; end if;
 if not exists(select 1 from public.bill_sponsor_placements where id=p_placement and is_active and now()>=starts_at and now()<ends_at) then return; end if;
 insert into public.bill_sponsor_daily_stats(placement_id,day,impressions,clicks)
 values(p_placement,(now() at time zone 'UTC')::date,(p_kind='impression')::int,(p_kind='click')::int)
 on conflict(placement_id,day) do update set impressions=bill_sponsor_daily_stats.impressions+excluded.impressions,clicks=bill_sponsor_daily_stats.clicks+excluded.clicks;
end $$;
revoke all on function civicraise_private.record_sponsor_event(uuid,text) from public,anon,authenticated;
grant execute on function civicraise_private.record_sponsor_event(uuid,text) to authenticated;
create function public.record_sponsor_event(p_placement uuid,p_kind text) returns void language sql security invoker set search_path='' as $$ select civicraise_private.record_sponsor_event(p_placement,p_kind) $$;
revoke all on function public.record_sponsor_event(uuid,text) from public,anon,authenticated;
grant execute on function public.record_sponsor_event(uuid,text) to authenticated;
-- No bill, stance, campaign identity, demographic or ad targeting data.
create table public.beta_activity_days(user_id uuid not null references public.profiles(id) on delete cascade,day date not null,feed_opens bigint not null default 0,campaign_opens bigint not null default 0,bill_reviews bigint not null default 0,campaign_follows bigint not null default 0,primary key(user_id,day));
alter table public.beta_activity_days enable row level security;
revoke all on public.beta_activity_days from public,anon,authenticated;
create index beta_activity_day_idx on public.beta_activity_days(day);
create function civicraise_private.record_beta_activity(p_kind text) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_kind is null or p_kind not in ('feed','campaign','review','follow') or auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and role='citizen') or exists(select 1 from public.advocate_profiles where id=auth.uid()) or exists(select 1 from public.demo_personas where user_id=auth.uid()) then return;end if;
 insert into public.beta_activity_days(user_id,day,feed_opens,campaign_opens,bill_reviews,campaign_follows)
 values(auth.uid(),(now() at time zone 'UTC')::date,(p_kind='feed')::int,(p_kind='campaign')::int,(p_kind='review')::int,(p_kind='follow')::int)
 on conflict(user_id,day) do update set feed_opens=beta_activity_days.feed_opens+excluded.feed_opens,campaign_opens=beta_activity_days.campaign_opens+excluded.campaign_opens,bill_reviews=beta_activity_days.bill_reviews+excluded.bill_reviews,campaign_follows=beta_activity_days.campaign_follows+excluded.campaign_follows;
end $$;
revoke all on function civicraise_private.record_beta_activity(text) from public,anon,authenticated;
grant execute on function civicraise_private.record_beta_activity(text) to authenticated;
create function public.record_beta_activity(p_kind text) returns void language sql security invoker set search_path='' as $$ select civicraise_private.record_beta_activity(p_kind) $$;
revoke all on function public.record_beta_activity(text) from public,anon,authenticated;
grant execute on function public.record_beta_activity(text) to authenticated;
create function civicraise_private.beta_engagement_summary() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() or coalesce(auth.jwt()->>'aal','aal1')<>'aal2' then raise exception using errcode='42501',message='Administrator MFA required'; end if;
 return (select jsonb_build_object('active_accounts',count(*),'returning_accounts',count(*) filter(where days>1),'feed_opens',coalesce(sum(feed_opens),0),'campaign_opens',coalesce(sum(campaign_opens),0),'bill_reviews',coalesce(sum(bill_reviews),0),'campaign_follows',coalesce(sum(campaign_follows),0)) from
  (select user_id,count(*) as days,sum(feed_opens) as feed_opens,sum(campaign_opens) as campaign_opens,sum(bill_reviews) as bill_reviews,sum(campaign_follows) as campaign_follows from public.beta_activity_days where day>=(now() at time zone 'UTC')::date-6 and not exists(select 1 from public.demo_personas d where d.user_id=beta_activity_days.user_id) group by user_id) x);
end $$;
revoke all on function civicraise_private.beta_engagement_summary() from public,anon,authenticated;
grant execute on function civicraise_private.beta_engagement_summary() to authenticated;
create function public.beta_engagement_summary() returns jsonb language sql stable security invoker set search_path='' as $$ select civicraise_private.beta_engagement_summary() $$;
revoke all on function public.beta_engagement_summary() from public,anon,authenticated;
grant execute on function public.beta_engagement_summary() to authenticated;
