# Daily CivicRaise QA testers

CivicRaise CI runs on pull requests, pushes to main, manual dispatch and daily at 13:23 UTC. It uses a fresh PostgreSQL 16 service named civicraise_test, a placeholder Supabase URL, and synthetic rollback-only fixtures. No production credentials or real payment providers are used. The five named testers are automated role-based suites, not independent AI agents or production user accounts.

The GitHub Actions job summary reports Citizen, Advocate, Admin, Security and Auditor results, including shared multi-role lifecycle checks. Each SQL suite is run independently even if an earlier suite fails. A failed suite annotates the workflow and returns nonzero. GitHub's normal Actions notifications depend on the account's notification settings. The separate Chromium check exercises the login/registration/recovery UI and restricted demo access at six screen widths.

Scope limits: local auth models sessions through fixtures and trusted claims; actual signup email delivery, login/reset with real credentials, and physical iOS Safari are not tested. The existing 10 demo personas are a separate simulation, not part of the QA schedule. No real user records are written.

View the latest job and summaries: https://github.com/segerstrategies/civicraise-mvp/actions/workflows/ci.yml
