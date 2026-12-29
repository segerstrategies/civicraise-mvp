begin;
insert into auth.users(id,email) values ('90000000-0000-4000-8000-000000000001','fixture-a@example.invalid'),('90000000-0000-4000-8000-000000000002','fixture-b@example.invalid'),('90000000-0000-4000-8000-000000000003','fixture-admin@example.invalid');
update public.profiles set role='admin' where id='90000000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000001',true);
insert into public.legislative_watchlist(user_id,bill_id,title) values(auth.uid(),'119/hr/42','Fixture bill');
insert into public.beta_feedback(user_id,category,area,note) values(auth.uid(),'bug','Legislation','Synthetic feedback only.');
do $$ begin
 begin insert into public.legislative_watchlist(user_id,bill_id,title) values('90000000-0000-4000-8000-000000000002','119/hr/42','Cross-account');raise exception 'Cross-account insert allowed';exception when insufficient_privilege then null;end;
 begin insert into public.beta_feedback(user_id,category,area,note,status) values(auth.uid(),'bug','Other','Fake resolved status','resolved');raise exception 'Injected status allowed';exception when insufficient_privilege then null;end;
 begin insert into public.campaign_messages(campaign_id,sender_id,recipient_id,body) values('90000000-0000-4000-8000-000000000010',auth.uid(),'90000000-0000-4000-8000-000000000002','Unauthorized contact');raise exception 'Unauthorized message allowed';exception when insufficient_privilege then null;end;
 if (select count(*) from public.demo_daily_notes)>0 then raise exception 'Non-demo sees demo notes';end if;
 begin insert into public.beta_invites(email) values('not-permitted@example.invalid');raise exception 'Invite access allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.legislative_watchlist) then raise exception 'Watchlist data leaked';end if;
 if exists(select 1 from public.beta_feedback) then raise exception 'Feedback leaked';end if;
end $$;
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
update public.beta_feedback set status='reviewing';
insert into public.beta_invites(email) values('invited@example.invalid');
update public.beta_registration_settings set invite_only=true;
reset role;
do $$ begin
 if not exists(select 1 from public.beta_feedback where status='reviewing') then raise exception 'Admin triage did not work'; end if;
 if not exists(select 1 from public.beta_registration_settings where invite_only) then raise exception 'Invite gate not enabled';end if;
 begin insert into auth.users(id,email) values('90000000-0000-4000-8000-000000000004','not-invited@example.invalid');raise exception 'Non-invited user registered';exception when insufficient_privilege then null;end;
 insert into auth.users(id,email) values('90000000-0000-4000-8000-000000000005','Invited@example.invalid');
end $$;
rollback;
