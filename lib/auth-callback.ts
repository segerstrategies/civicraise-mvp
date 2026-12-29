import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { callbackDestination, safeNextPath, socialCallbackPath, socialHandoffNext, socialNextCookie } from '@/lib/oauth'

export async function handleAuthCallback(request: Request, social = false) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const flow = social ? 'oauth' : url.searchParams.get('flow')
  const next = social
    ? socialHandoffNext(request.headers.get('cookie'), url.origin)
    : safeNextPath(url.searchParams.get('next'), url.origin)
  function redirect(target: URL) {
    const response = NextResponse.redirect(target)
    if (social) response.cookies.set(socialNextCookie, '', { path: socialCallbackPath, maxAge: 0, sameSite: 'lax', secure: url.protocol === 'https:' })
    return response
  }
  const fail = (reason: string) => {
    const target = new URL('/auth', url.origin)
    target.searchParams.set('error', reason)
    if (next) target.searchParams.set('next', next)
    return redirect(target)
  }
  if (url.searchParams.has('error')) return fail('oauth_denied')
  if (!code) return fail('missing_code')

  const sb = await createClient()
  if (!sb) return fail('not_configured')
  const { error } = await sb.auth.exchangeCodeForSession(code)
  // Do not expose raw provider error messages or OAuth codes in the redirect.
  if (error) return fail('auth_failed')

  const { data: { user }, error: userError } = await sb.auth.getUser()
  if (userError || !user || user.is_anonymous || !user.email_confirmed_at || !user.email) {
    await sb.auth.signOut()
    return fail('confirm_email')
  }
  if (flow === 'recovery') return redirect(new URL('/auth/reset', url.origin))
  // For OAuth even with a deep link, a first-time account completes onboarding.
  if (!social && flow !== 'oauth' && next) return redirect(new URL(next, url.origin))
  const { data: profile, error: profileError } = await sb
    .from('profiles')
    .select('onboarding_completed_at')
    .eq('id', user.id)
    .maybeSingle()
  const destination = callbackDestination(flow, next, !profileError && !!profile?.onboarding_completed_at)
  return redirect(new URL(destination, url.origin))
}
