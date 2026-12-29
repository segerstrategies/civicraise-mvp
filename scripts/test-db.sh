#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Set DATABASE_URL to a local, disposable civicraise_test PostgreSQL database." >&2
  exit 2
fi

if [[ ! "$DATABASE_URL" =~ ^postgres(ql)?://([^/]*@)?(localhost|127\.0\.0\.1)(:[0-9]+)?/civicraise_test([?].*)?$ ]]; then
  echo "Refusing to run migrations: DATABASE_URL must point to localhost or 127.0.0.1 and database civicraise_test." >&2
  exit 2
fi

psql "$DATABASE_URL" --set ON_ERROR_STOP=1 --file tests/database-bootstrap.sql

for migration in supabase/migrations/*.sql; do
  echo "Applying $migration"
  psql "$DATABASE_URL" --set ON_ERROR_STOP=1 --file "$migration"
done

# Supabase grants table access separately from row-level policies.
psql "$DATABASE_URL" --set ON_ERROR_STOP=1 --command "grant select on all tables in schema public to authenticated;"

# Run each check independently. A failed suite must not suppress subsequent checks.
# Every test uses rollback-only fixtures and the same local-only database guard.
declare -A results
failed=0
run_suite() {
  local suite="$1"
  echo "::group::QA suite: $suite"
  if psql "$DATABASE_URL" --set ON_ERROR_STOP=1 --file "supabase/tests/$suite.sql"; then
    results["$suite"]="PASS"
  else
    results["$suite"]="FAIL"
    failed=1
    echo "::error::QA suite failed: $suite"
  fi
  echo "::endgroup::"
}
for suite in admin_workflow test_pledges campaign_engagement v01_atomic_review campaign_setup_guards demo_persona_budget legacy_function_security registration_required admin_mfa beta_intelligence bill_discussions_and_floor beta_inbox_sponsor_metrics; do
  run_suite "$suite"
done

report="$(mktemp)"
trap 'rm -f "$report"' EXIT
printf '## CivicRaise daily QA — test money only\n\n| Tester | Result | Checks |\n|---|---|---|\n' > "$report"
role_report() {
  local role="$1" checks="$2" status="PASS" suite
  shift 2
  for suite in "$@"; do
    if [[ "${results[$suite]:-FAIL}" != "PASS" ]]; then status="FAIL"; fi
  done
  printf '| %s | %s | %s |\n' "$role" "$status" "$checks" >> "$report"
}
role_report Citizen 'Fixture registration, profile and campaign access, pledge, review, voting' registration_required test_pledges campaign_engagement v01_atomic_review
role_report Advocate 'RFP access, verified bid, award status, contract, milestone submission' v01_atomic_review admin_workflow
role_report Admin 'Campaign setup, verification, bid selection, disputes, ratification' campaign_setup_guards admin_workflow v01_atomic_review admin_mfa
role_report Security 'Guest denial, permissions, legacy RPC restrictions, MFA' registration_required legacy_function_security admin_mfa v01_atomic_review beta_intelligence bill_discussions_and_floor beta_inbox_sponsor_metrics
role_report Auditor 'Test budgets, pledge ledger linkage, ratification audit, atomic rollback' demo_persona_budget test_pledges v01_atomic_review admin_workflow
printf '\nDatabase integration results; the separate Chromium check covers registration UI and restricted demo routes. Authentication is modeled using local test fixtures, not live email or production accounts.\n' >> "$report"
cat "$report"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then cat "$report" >> "$GITHUB_STEP_SUMMARY"; fi
exit "$failed"
