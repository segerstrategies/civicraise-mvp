begin;
insert into auth.users(id,email) values
 ('82000000-0000-4000-8000-000000000001','inbox-voter1@example.invalid'),
 ('82000000-0000-4000-8000-000000000002','inbox-voter2@example.invalid'),
 ('82000000-0000-4000-8000-000000000003','inbox-advocate@example.invalid'),
 ('82000000-0000-4000-8000-000000000004','inbox-admin@example.invalid');
update public.profiles set role='advocate' where id='82000000-0000-4000-8000-000000000003';
update public.profiles set role='admin' where id='82000000-0000-4000-8000-000000000004';
insert into public.bill_sponsor_placements(id,bill_id,side,sponsor,headline,body,destination_url,is_active,starts_at,ends_at) values
 ('82000000-0000-4000-8000-000000000005','119/hr/42','SUPPORT','Fixture','Fixture ad','Test only','https://example.invalid',true,now()-interval '1 hour',now()+interval '1 day'),
 ('82000000-0000-4000-8000-000000000006','119/hr/42','OPPOSE','Fixture','Future ad','Test only','https://example.invalid',true,now()+interval '1 hour',now()+interval '1 day');
insert into public.bill_sponsor_quotes values('82000000-0000-4000-8000-000000000005',50000);
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000001',true);
insert into public.legislation_stances(user_id,bill_code,stance) values(auth.uid(),'119/HR/42','SUPPORT');
insert into public.bill_discussion_posts(bill_id,side,author_id,body) values('119/hr/42','SUPPORT',auth.uid(),'Original message');
select public.record_beta_activity('feed'),public.record_beta_activity('review');
select public.record_sponsor_event('82000000-0000-4000-8000-000000000005','impression');
select public.record_sponsor_event('82000000-0000-4000-8000-000000000006','impression');
do $$ begin
 if exists(select 1 from public.bill_sponsor_quotes) or exists(select 1 from public.bill_sponsor_daily_stats) or exists(select 1 from public.beta_activity_days) then raise exception 'Restricted analytics leaked';end if;
 begin perform public.beta_engagement_summary();raise exception 'Voter got aggregate';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000002',true);
insert into public.legislation_stances(user_id,bill_code,stance) values(auth.uid(),'119/HR/42','SUPPORT'),(auth.uid(),'119/HR/43','SUPPORT');
insert into public.bill_discussion_posts(bill_id,side,author_id,body,reply_to) select '119/hr/42','SUPPORT',auth.uid(),'Reply',id from public.bill_discussion_posts where body='Original message';
do $$ begin
 begin insert into public.bill_discussion_posts(bill_id,side,author_id,body,reply_to) select '119/hr/43','SUPPORT',auth.uid(),'Cross bill',id from public.bill_discussion_posts where body='Original message';raise exception 'Cross-bill reply allowed';exception when check_violation then null;end;
end $$;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000003',true);
select public.record_sponsor_event('82000000-0000-4000-8000-000000000005','click'),public.record_beta_activity('review');
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$ begin
 if (select impressions from public.bill_sponsor_daily_stats where placement_id='82000000-0000-4000-8000-000000000005')<>1 or (select clicks from public.bill_sponsor_daily_stats where placement_id='82000000-0000-4000-8000-000000000005')<>0 or exists(select 1 from public.bill_sponsor_daily_stats where placement_id='82000000-0000-4000-8000-000000000006') then raise exception 'Sponsor role/schedule filter failed';end if;
 if (public.beta_engagement_summary()->>'bill_reviews')::bigint<>1 then raise exception 'Review metric did not exclude advocate';end if;
 if (select price_cents from public.bill_sponsor_quotes where placement_id='82000000-0000-4000-8000-000000000005')<>50000 then raise exception 'Admin cannot see quote';end if;
end $$;
rollback;
