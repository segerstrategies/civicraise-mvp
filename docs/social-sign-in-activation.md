# CivicRaise social sign-in activation (beta)

Google and LinkedIn OIDC use Supabase Auth and the existing registered-account / confirmed-email / MFA gates. The login page discovers **enabled** providers from the public Auth settings endpoint; unavailable providers are not offered. Email registration, confirmation, reset, and login remain available. First-time social users reach the normal onboarding screen and receive the normal citizen profile from the existing Auth trigger. The social flow requests only the provider's standard identity information, not contacts, connections, posting, or marketing access.

## Verified production endpoints

- Site: https://civicraise-mvp.vercel.app
- Supabase project: `jfzibywgvuehnjkeeojh`
- Provider callback URI (Google and LinkedIn): `https://jfzibywgvuehnjkeeojh.supabase.co/auth/v1/callback`
- Supabase allowed **application** callback URI: `https://civicraise-mvp.vercel.app/auth/callback/oauth` (exact; no wildcard needed for this flow). Keep all existing email/recovery redirect settings.
- Supabase Dashboard: https://supabase.com/dashboard/project/jfzibywgvuehnjkeeojh/auth/providers
- URL configuration: https://supabase.com/dashboard/project/jfzibywgvuehnjkeeojh/auth/url-configuration

At implementation time (2026-12-28) the production public Auth settings returned Google=false and LinkedIn OIDC=false; email signup was enabled. Do not claim live provider login until their registrations and verified end-to-end tests are complete.

## Google

1. In the authorized company Google Cloud project, register a **Web application** OAuth client under Google Auth Platform. Configure application identity/contact/support and the audience appropriate for the limited beta.
2. Add the verified provider callback URI above under Authorized redirect URIs. Add the production site origin if required by Google.
3. Enter the OAuth client ID and secret directly into the production Supabase Google provider configuration; do not paste provider secrets into the repository, chat, frontend variables, or CI logs. Enable Google only when the consent configuration is ready.
4. If using Google's testing audience, enroll only authorized human beta testers or use the appropriate approved audience before wider launch.

Official guide: https://supabase.com/docs/guides/auth/social-sign-in/auth-google

## LinkedIn

1. In the authorized business LinkedIn Developer account, create or use a CivicRaise app associated with the appropriate business LinkedIn Page and brand assets. Request the **Sign In with LinkedIn using OpenID Connect** product and complete any app/page approval steps.
2. Add the verified provider callback URI above to LinkedIn's authorized redirect URLs.
3. Configure the client ID and secret directly in the production Supabase **LinkedIn (OIDC)** provider; do not enable the obsolete LinkedIn provider. Use standard OIDC identity scopes only. Do not request connections or publishing privileges.

Official guide: https://supabase.com/docs/guides/auth/social-sign-in/auth-linkedin

## Secure activation and verification

- Keep the Supabase Site URL at the verified production site, add the exact application callback URI without removing existing redirect entries, and use separate staging provider applications/credentials if staging is tested. Do not use a production key or wildcard host in staging.
- Verify provider flags using the public `GET /auth/v1/settings` response with the publishable API key. Do not fetch or print OAuth secrets. Ensure email-only signup and recovery still work.
- Verify both providers with consenting human beta testers: first-time account creation, correct profile/default citizen authorization, confirmed email, onboarding, repeat login, existing verified-email account behavior, MFA, canceled authorization, invalid callback, and logout. Never link an account without the provider's verification.
- The existing demo-only notice is acknowledged before provider buttons are enabled; no formal legal-policy acceptance system is introduced by this patch. The user who signs in with a provider is still subject to normal app permissions; never infer advocate/admin status from provider information.
- Do not use the ten fictional demo accounts to authenticate against a real identity provider. Mock provider responses in CI only. The browser tests validate the generated PKCE redirects, state-safe return path and disabled-provider fallback; real provider consent and session exchange still require a live authorized test.
- If provider setup fails, disable that provider in Supabase and preserve email login; no application redeployment is needed to hide the provider on a fresh auth page.
