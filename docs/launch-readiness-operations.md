# CivicRaise release gates and operating runbook — 2026-12-27

This is an internal engineering and owner-review record, not an independent security certification or legal opinion. Human beta recruitment is owned by Bill; do not enroll or contact people automatically. No commercial payments or real advocacy commitments are authorized.

## Status and evidence
- Main baseline: 763a4ba2ca69f8d45fc4b198804a6a8943a78ae1; CI run 52180194209 passed 34/34 synthetic journeys across citizen, advocate, admin, security and auditor. Those results use a disposable local stack.
- Production Supabase project is ACTIVE_HEALTHY in Canada Central. Security advisor found zero ERROR findings and one WARN: leaked-password protection is disabled. Health advisor had no findings. Performance advisors returned 21 RLS initplan warnings, 67 multiple-permissive-policy warnings and 24 unused-index notices; these are scale review items, not proof of an access-control failure.
- Supabase organization plan is Free. Leaked-password screening and provider-managed daily backups require Pro or above. No purchase or plan change is authorized. Do not store unencrypted production exports in GitHub, public artifacts or chat.
- Automated mobile viewport tests are not evidence of physical iOS/Android testing. Local account creation/recovery UI is not proof of actual email delivery.
- Existing legal draft is unapproved; the public demo notice is a factual operational disclosure only, not finalized legal terms.
- CI authenticates with five fixture roles, verifies RLS/negative access tests and MFA enrollment/challenge; it is not a third-party penetration test.
- The separate daily production smoke workflow checks connectivity, mock-money boundary, public notice, protective headers, guest access and cron authentication without performing mutations. Failures must be investigated; successful health alone is not a release approval.

## Security gates
1. Owner confirms administrator roster, verifies TOTP enrollment for each privileged account, and verifies server-side AAL2 enforcement on privileged mutations. Never share MFA seeds. Review recovery ownership and revoke stale sessions.
2. Enable breached-password screening when the selected plan supports it. Verify server-side password minimum, confirmation, rate limits, recovery behavior and anti-abuse configuration. Do not reset genuine user passwords as a test.
3. Commission independent scope-limited penetration test against staging with disposable accounts: broken access control, IDOR, RLS and RPC role boundaries, auth/session, rate limits, inputs, XSS/CSRF, upload/link behavior, secret exposure and audit integrity. Track and retest findings; no destructive production exercises. No claim of certification until a qualified independent tester signs off.
4. Validate dependency, lockfile and runtime updates with CI; review provider advisories and hosting logs. Do not remove unused indexes or combine permissive policies without workload measurements and authorization regression tests.
5. If evidence-file uploads are introduced, use private storage, narrow object policies, size/type limits, malware controls and expiring access. Never introduce public buckets for confidential evidence.

## Backups and restoration
- Owner selects either managed daily backups (paid) or encrypted off-site exports managed by an approved operator. Set a proposed 24-hour recovery point objective and 8-hour recovery time objective, subject to owner approval and restore measurements.
- For the Free plan, use supported Supabase CLI db dump procedures with a verified production project reference, securely held credentials, encrypted destination and access logs. Include app schema/data and explicitly plan Auth and Storage recovery; database backups do not contain Storage file bytes. Do not copy genuine accounts to shared staging. Prefer a restricted restore environment and synthetic restore drills.
- Daily verify backup completion and timestamp; monthly test restoration into an isolated environment using approved access and scrub personal data where possible. Document restore duration, checksums, row counts and application smoke checks. Never restore over production as a drill.
- Current backup completion and a usable restore are NOT verified. Treat backup/restore as blocking public release.

## Incident response / monitoring
- Daily QA and read-only production smoke: review execution and report unavailable evidence as blocked. Alert owner on failing health, wrong money mode, unauthenticated access, cron failure, or critical access-control findings. Provider logs: minimize personal information, avoid logging credentials or token-bearing URLs.
- P0: suspected data disclosure, privilege escalation, or money-mode change. Stop affected functionality, preserve evidence and timestamps, restrict access, contact owner and counsel promptly; rotate compromised credentials narrowly; assess notification obligations with counsel. Do not delete logs or claim no breach until investigated.
- P1: failed sign-in, inaccessible workflow, missed backup or major availability incident. Assign operator, inspect deploy/API/DB logs, roll back only to a known safe compatible release, check recovery and inform owner. P2: UI/performance regression, record issue and regression case.
- Post-incident: timeline, affected data and systems, containment, root cause, remedial changes, independent verification, and owner sign-off before reopening. Keep sensitive incident records in a restricted approved location.

## Data lifecycle and support
- Proposed only: minimize optional personal information, restrict audit/support access, define a purpose-specific retention schedule for accounts, campaign records, security logs and backup copies. Counsel and owner approve periods, legal holds, and rights handling before publishing.
- Establish verified contact and identity verification for access/correction/deletion requests; log request and disposition, export only the requester's permitted information, review legal/audit retention before deletion, communicate what cannot be deleted and why. Never erase audit/financial records or production accounts casually.
- Verify actual analytics, Guide/email providers, data residency, subprocessors, retention and cross-border transfers. No blanket privacy assurances until verified.

## Email and device checks
- Confirm SMTP provider, sender/domain verification, deliverability, SPF/DKIM/DMARC, exact redirect allowlist, confirmation required, recovery and resend rate limits. Provider secret values must not be committed or copied. Use an owner-controlled disposable test mailbox; verify actual messages, links, one-time recovery and post-reset session invalidation. Never send to real beta prospects.
- Run physical iOS Safari and Android Chrome checks for sign-up, onboarding, campaign proposal, pledges and review; ensure touch controls/keyboard/zoom work. Automated mobile-width checks are a baseline, not physical verification.

## Real-money release remains disabled
Counsel and payment provider must approve the operating entity and custody model, customer funds treatment, lobbying/advocacy compliance, applicable campaign-finance distinctions, registration/reporting duties, foreign-agent/foreign-funding risk if applicable, contracts, fraud/identity checks, privacy, refunds/chargebacks and dispute handling. Accounting validates reconciliation, tax and revenue recognition. Never connect payment credentials, accept cards, hold funds, or enable disbursements before documented approval and end-to-end reconciliation in sandbox.

## Source references
- Supabase password security: https://supabase.com/docs/guides/auth/password-security
- Supabase backups: https://supabase.com/docs/guides/platform/backups
- FTC business data security: https://www.ftc.gov/business-guidance/resources/protecting-personal-information-guide-business
- US Senate lobbying registration/reporting: https://www.senate.gov/lobby/
- Security and legal owner review: [demo terms/privacy review](demo-terms-privacy-review.md)
