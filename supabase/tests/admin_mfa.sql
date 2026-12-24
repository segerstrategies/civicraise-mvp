begin;
insert into auth.users(id,email) values('40000000-0000-0000-0000-000000000001','mfa-test@example.invalid');
update public.profiles set role='admin' where id='40000000-0000-0000-0000-000000000001';
insert into auth.mfa_factors(id,user_id,status,factor_type,created_at,updated_at) values('40000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','verified','totp',now(),now());
select set_config('request.jwt.claim.sub','40000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"40000000-0000-0000-0000-000000000001","aal":"aal1"}',true);
set local role authenticated;
do $$ begin
 if public.is_admin() then raise exception 'Enrolled admin has AAL1 privileges'; end if;
 begin
  perform public.admin_advance_campaign('40000000-0000-0000-0000-000000000009','FUNDING');
  raise exception 'AAL1 admin advanced campaign'; exception when insufficient_privilege then null; end;
 begin
  perform public.admin_select_bid('40000000-0000-0000-0000-000000000009');
  raise exception 'AAL1 admin selected bid'; exception when insufficient_privilege then null; end;
 begin
  perform public.admin_set_milestone_due_at('40000000-0000-0000-0000-000000000009',now());
  raise exception 'AAL1 admin edited deadline'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"40000000-0000-0000-0000-000000000001","aal":"aal2"}',true);
do $$ begin if not public.is_admin() then raise exception 'AAL2 admin denied'; end if; end $$;
reset role;
rollback;
select 'MFA admin authorization passed' result;
