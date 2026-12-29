export type SocialProvider = 'google' | 'linkedin_oidc';
export const socialProviders: ReadonlyArray<{ id: SocialProvider; label: string }> = [
  { id: 'google', label: 'Google' },
  { id: 'linkedin_oidc', label: 'LinkedIn' },
];

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
}

/** Never advertise disabled providers or the obsolete LinkedIn OAuth provider. */
export function enabledSocialProviders(settings: unknown): SocialProvider[] {
  const external = record(record(settings).external);
  return socialProviders.filter(({ id }) => external[id] === true).map(({ id }) => id);
}

/** Public settings endpoint. No access token or provider secret is sent. */
export async function fetchEnabledSocialProviders(url: string | undefined, publishableKey: string | undefined, signal?: AbortSignal): Promise<SocialProvider[]> {
  if (!url || !publishableKey) return [];
  try {
    const endpoint = new URL('/auth/v1/settings', url);
    const response = await fetch(endpoint.toString(), {
      headers: { apikey: publishableKey, Accept: 'application/json' },
      cache: 'no-store', credentials: 'omit', signal,
    });
    if (!response.ok) return [];
    return enabledSocialProviders(await response.json());
  } catch { return []; }
}

/** Only allow safe, internal application destinations, shared by client and callback. */
export function safeNextPath(requested: string | null, origin: string): string | null {
  if (!requested?.startsWith('/') || requested.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(requested)) return null;
  try {
    const destination = new URL(requested, origin);
    const decoded = decodeURIComponent(destination.pathname);
    if (destination.origin !== origin || decoded.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(decoded) ||
        decoded.startsWith('/auth') || decoded === '/api' || decoded.startsWith('/api/')) return null;
    return destination.pathname + destination.search + destination.hash;
  } catch { return null; }
}

export function callbackUrl(origin: string, requested: string | null, flow?: 'oauth' | 'recovery'): string {
  const target = new URL('/auth/callback', origin);
  const next = safeNextPath(requested, origin);
  if (next && flow !== 'recovery') target.searchParams.set('next', next);
  if (flow) target.searchParams.set('flow', flow);
  return target.toString();
}

/** Exact callback URL permits a narrow production redirect allowlist. */
export const socialCallbackPath = '/auth/callback/oauth';
export const socialNextCookie = 'civicraise_oauth_next';
export function socialCallbackUrl(origin: string): string {
  return new URL(socialCallbackPath, origin).toString();
}
export function socialHandoffCookie(origin: string, requested: string | null): string {
  const next = safeNextPath(requested, origin) || '';
  return socialNextCookie + '=' + encodeURIComponent(next) + '; Path=' + socialCallbackPath +
    '; Max-Age=900; SameSite=Lax' + (new URL(origin).protocol === 'https:' ? '; Secure' : '');
}
/** Call only from the explicit browser sign-in click, never during render. */
export function persistSocialHandoff(requested: string | null): void {
  document.cookie = socialHandoffCookie(window.location.origin, requested);
}
export function socialHandoffNext(cookieHeader: string | null, origin: string): string | null {
  if (!cookieHeader) return null;
  const cookie = cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith(socialNextCookie + '='));
  if (!cookie) return null;
  try { return safeNextPath(decodeURIComponent(cookie.slice(socialNextCookie.length + 1)), origin); }
  catch { return null; }
}

export function socialLoginAllowed(provider: SocialProvider, enabled: readonly SocialProvider[], acknowledged: boolean): boolean {
  return acknowledged && enabled.includes(provider);
}

/** Social users without completed onboarding always finish it before deep links. */
export function callbackDestination(flow: string | null, next: string | null, onboarded: boolean): string {
  if (flow === 'recovery') return '/auth/reset';
  if (flow === 'oauth' && !onboarded) return '/onboarding';
  return next || (onboarded ? '/dashboard' : '/onboarding');
}

export function authErrorMessage(code: string | null): string {
  switch (code) {
    case 'oauth_denied': return 'Sign-in was canceled or permission was declined. You can try again or use email.';
    case 'missing_code':
    case 'auth_failed': return 'We could not complete sign-in. Please try again or use email.';
    case 'confirm_email': return 'Confirm your email address before signing in.';
    case 'not_configured': return 'CivicRaise is not connected to its account service. Try again later.';
    default: return '';
  }
}
