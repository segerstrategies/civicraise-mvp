#!/usr/bin/env bash
# Exercise a disposable backup/restore without ever accessing a hosted project.
set -euo pipefail
if [[ ! "${DATABASE_URL:-}" =~ ^postgres(ql)?://([^/]*@)?(localhost|127\.0\.0\.1)(:[0-9]+)?/civicraise_test$ ]]; then
 echo "Refusing restore drill: expected disposable localhost civicraise_test." >&2;exit 2
fi
restore_url="${DATABASE_URL%/civicraise_test}/civicraise_restore_test"
scratch="$(mktemp -d)"
created=0
cleanup(){ if [[ "$created" = 1 ]]; then psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'DROP DATABASE civicraise_restore_test' >/dev/null || true; fi; rm -rf "$scratch"; }
trap cleanup EXIT
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
insert into auth.users(id,email) values ('a0000000-0000-4000-8000-000000000001','restore-qa@example.invalid');
insert into public.legislative_watchlist(user_id,bill_id,title) values ('a0000000-0000-4000-8000-000000000001','119/hr/42','Restore drill sentinel');
SQL
if [[ ! "${POSTGRES_CONTAINER:-}" =~ ^[a-f0-9]{12,64}$ ]]; then echo "Disposable PostgreSQL service container required." >&2; exit 2; fi
# Use the exact server-major pg_dump/pg_restore binaries inside the CI service.
docker exec "$POSTGRES_CONTAINER" pg_dump -U postgres --format=custom --no-owner civicraise_test > "$scratch/backup.dump"
sha256sum "$scratch/backup.dump"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'CREATE DATABASE civicraise_restore_test'
created=1
started=$(date +%s)
docker exec -i "$POSTGRES_CONTAINER" pg_restore -U postgres --exit-on-error --no-owner --dbname=civicraise_restore_test < "$scratch/backup.dump"
psql "$restore_url" -v ON_ERROR_STOP=1 <<'SQL'
do $$ begin
if not exists(select 1 from public.legislative_watchlist where user_id='a0000000-0000-4000-8000-000000000001' and title='Restore drill sentinel') then raise exception 'Missing restored sentinel';end if;
if not exists(select 1 from pg_class where oid='public.legislative_watchlist'::regclass and relrowsecurity) then raise exception 'RLS missing after restore';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000002',false);
do $$ begin if exists(select 1 from public.legislative_watchlist) then raise exception 'Privacy policy missing after restore';end if;end $$;
reset role;
SQL
echo "Disposable schema/data/watchlist-RLS restore passed in $(($(date +%s)-started)) seconds. Not a hosted production backup test."
