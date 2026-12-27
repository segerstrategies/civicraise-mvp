# Daily CivicRaise QA testers

CivicRaise CI runs on pull requests, pushes to main, manual dispatch and daily at 13:23 UTC. It uses a fresh PostgreSQL 16 service named civicraise_test, a placeholder Supabase URL, and synthetic rollback-only fixtures. No production credentials or real payment providers are used. The five named testers are automated role-based suites, not independent AI agents or production user accounts.

The GitHub Actions job summary reports Citizen, Advocate, Admin, Security and Auditor results, including shared multi-role lifecycle checks. Each SQL suite is run independently even if an earlier suite fails. A failed suite annotates the workflow and returns nonzero. GitHub's normal Actions notifications depend on the account's notification settings. The separate Chromium check exercises the login/registration/recovery UI and restricted demo access at six screen widths.

Scope limits: local auth models sessions through fixtures and trusted claims; actual signup email delivery, login/reset with real credentials, and physical iOS Safari are not tested. The existing 10 demo personas are a separate simulation, not part of the QA schedule. No real user records are written.

View the latest job and summaries: https://github.com/segerstrategies/civicraise-mvp/actions/workflows/ci.yml

## Authenticated exploratory journeys

The additional `authenticated-journeys` job runs on the same daily schedule, pushes, PRs and manual dispatch. It starts a fresh local Supabase stack (Postgres, Auth and PostgREST) and a Next.js build pointed only to `127.0.0.1`. The local service key is used exclusively for provisioning synthetic accounts and independently verifying resulting fixture state. No production credentials, live users, real payments, external advocacy, mail or deployment modifications are involved. The job shuts down the local stack without retaining its database.

The five role suites exercise registered browser sessions, and share a synthetic end-to-end lifecycle:

- **Citizen:** actual local registration, onboarding, private legislation stance changes, campaign proposal, discovery, saved campaign, $100 mock pledge, dashboard, deliverable review, dispute and revised ratification vote.
- **Advocate:** two synthetic advocate accounts, profile editing, competing $90/$95 bids, dashboard, resulting contract and deliverable submission.
- **Admin:** review the proposal, configure RFP/milestone, publish, verify advocates, open the RFP, select a bid, resolve dispute and finalize ratification.
- **Security:** guest access restrictions, normal-account role escalation and admin route denial, non-backer and cross-contract denial, real local MFA enrollment and second-session assurance checks.
- **Auditor:** independent local fixture verification of funding/pledge totals, single contract and ballot, ledger references and zero-value approval, audit events and no payout. Auditor and Security are test responsibilities, not new application roles; the admin UI is read through the actual admin session.

Each journey captures PASS/FAIL/BLOCKED, actual observed effects, elapsed time, layout overflow notes and browser runtime errors. Dependencies are explicit so a failed setup or earlier action never creates a false pass. The final observed fixture snapshot is logged even after a partial journey. Job summaries and the `civicraise-authenticated-journeys` artifact contain the notes/action journal (Markdown and JSON); failure-to-start is explicitly BLOCKED. No passwords, session tokens, authenticator secrets or production rows belong in artifacts. No arbitrary production permissions are granted.

The original PostgreSQL tests and six-width unauthenticated Chromium checks remain. This new deterministic automation is not an independent human UX reviewer or autonomous agent capable of proposing a subjective product redesign; its report supplies observed friction, faults and verified changes for review. One path per workflow is not exhaustive coverage. External email delivery and physical Safari/device validation are still separate launch checks.

If the dispute queue fails to render, the test retains the Admin UI failure and independently checks the existing authenticated admin dispute API, so the citizen and auditor journeys can continue without bypassing role checks. Visible alert text and independent query diagnostics are logged. The initial funding reconciliation runs even when final ratification is blocked.
