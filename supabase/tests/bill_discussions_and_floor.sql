begin;
insert into auth.users(id,email) values
 ('81000000-0000-4000-8000-000000000001','board-support@example.invalid'),
 ('81000000-0000-4000-8000-000000000002','board-oppose@example.invalid'),
 ('81000000-0000-4000-8000-000000000003','board-lobbyist@example.invalid'),
 ('81000000-0000-4000-8000-000000000004','board-admin@example.invalid');
update public.profiles set role='advocate' where id='81000000-0000-4000-8000-000000000003';
update public.profiles set role='admin' where id='81000000-0000-4000-8000-000000000004';
do $$ begin
 begin
  insert into public.campaigns(slug,title,goal_cents,status) values('bad-floor-test','Invalid new goal',499999,'DRAFT');
  raise exception 'Sub-minimum new campaign allowed';
 exception when check_violation then null;
 end;
end $$;
insert into public.campaigns(slug,title,goal_cents,status) values('valid-floor-test','Valid $5000 campaign',500000,'DRAFT');
do $$ begin
 begin
  update public.campaigns set goal_cents=499999 where slug='valid-floor-test';
  raise exception 'Sub-minimum campaign change allowed';
 exception when check_violation then null;
 end;
 if has_table_privilege('anon','public.bill_discussion_posts','select') then raise exception 'Guest can read boards'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
insert into public.legislation_stances(user_id,bill_code,stance) values(auth.uid(),'119/HR/42','SUPPORT');
do $$ begin
 begin
  insert into public.campaign_proposals(submitted_by,title,objective,proposed_goal_cents,issue_areas) values(auth.uid(),'Invalid new proposal','Synthetic minimum test objective.',499999,array['Education']);
  raise exception 'Sub-minimum proposal allowed';
 exception when check_violation then null;
 end;
 begin
  insert into public.bill_discussion_posts(bill_id,side,author_id,body) values('119/hr/42','OPPOSE',auth.uid(),'Wrong board');
  raise exception 'Wrong-side posting allowed';
 exception when insufficient_privilege then null;
 end;
 begin
  insert into public.bill_discussion_posts(bill_id,side,author_id,body) values('118/hr/42','SUPPORT',auth.uid(),'Wrong Congress');
  raise exception 'Cross-Congress posting allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
insert into public.campaign_proposals(submitted_by,title,objective,proposed_goal_cents,issue_areas) values(auth.uid(),'Valid new proposal','Synthetic minimum test objective.',500000,array['Education']);
insert into public.bill_discussion_posts(bill_id,side,author_id,body) values('119/hr/42','SUPPORT',auth.uid(),'Synthetic supporter message');
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
insert into public.legislation_stances(user_id,bill_code,stance) values(auth.uid(),'119/HR/42','OPPOSE');
insert into public.bill_discussion_posts(bill_id,side,author_id,body) values('119/hr/42','OPPOSE',auth.uid(),'Synthetic opponent message');
do $$ begin
 if (select count(*) from public.bill_discussion_posts where bill_id='119/hr/42')<>2 then raise exception 'Both viewpoints not visible'; end if;
 begin
  insert into public.bill_sponsor_placements(bill_id,side,sponsor,headline,body,destination_url,ends_at) values('119/hr/42','OPPOSE','Fixture sponsor','Fixture ad','Fixture only','https://example.invalid',now()+interval '1 day');
  raise exception 'Voter created ad';
 exception when insufficient_privilege then null;
 end;
end $$;
insert into public.bill_discussion_reports(post_id,reporter_id) select id,auth.uid() from public.bill_discussion_posts where bill_id='119/hr/42' and side='SUPPORT';
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select 1 from public.bill_discussion_posts) then raise exception 'Lobbyist sees voter boards';end if;
 begin
  insert into public.bill_discussion_posts(bill_id,side,author_id,body) values('119/hr/42','SUPPORT',auth.uid(),'Wrong role');
  raise exception 'Lobbyist posted';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
insert into public.bill_sponsor_placements(bill_id,side,sponsor,headline,body,destination_url,is_active,starts_at,ends_at) values
 ('119/hr/42','SUPPORT','Fixture supporter','Fixture active placement','Synthetic paid inventory','https://example.invalid',true,now()-interval '1 hour',now()+interval '1 day'),
 ('119/hr/42','OPPOSE','Fixture opponent','Fixture draft placement','Synthetic paid inventory','https://example.invalid',false,now()-interval '1 hour',now()+interval '1 day'),
 ('119/hr/42','OPPOSE','Fixture expired','Fixture expired placement','Synthetic paid inventory','https://example.invalid',true,now()-interval '2 days',now()-interval '1 day');
update public.bill_discussion_posts set hidden_at=now() where bill_id='119/hr/42' and side='SUPPORT';
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
do $$ begin
 if (select count(*) from public.bill_discussion_posts where bill_id='119/hr/42')<>1 then raise exception 'Moderated post leaked'; end if;
 if (select count(*) from public.bill_sponsor_placements where bill_id='119/hr/42')<>1 then raise exception 'Ad draft or expired placement leaked, or opposing side hidden'; end if;
end $$;
delete from public.bill_discussion_posts where bill_id='119/hr/42' and author_id=auth.uid();
do $$ begin
 if exists(select 1 from public.bill_discussion_posts where bill_id='119/hr/42') then raise exception 'Own message deletion failed'; end if;
end $$;
rollback;
