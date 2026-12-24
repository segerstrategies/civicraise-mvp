import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const requestedNext = url.searchParams.get('next')
  if (!code) return NextResponse.redirect(new URL('/auth?error=missing_code', url.origin))

  const sb = await createClient()
  if (!sb) return NextResponse.redirect(new URL('/auth?error=not_configured', url.origin))
  const { error } = await sb.auth.exchangeCodeForSession(code)
  if (error) return NextResponse.redirect(new URL(`/auth?error=${encodeURIComponent(error.message)}`, url.origin))
  let safeRequestedNext: string | null = null
  if (requestedNext?.startsWith('/') && !requestedNext.startsWith('//') && !requestedNext.includes('\\')) {
    const target = new URL(requestedNext, url.origin)
    if (target.origin === url.origin && !target.pathname.startsWith('/auth') && !target.pathname.startsWith('/api/')) {
      safeRequestedNext = target.pathname + target.search + target.hash
    }
  }
  const { data: { user }, error: userError } = await sb.auth.getUser()
  if (userError || !user || user.is_anonymous || !user.email_confirmed_at) {
    await sb.auth.signOut()
    return NextResponse.redirect(new URL('/auth?error=confirm_email', url.origin))
  }
  if (url.searchParams.get('flow') === 'recovery') {
    return NextResponse.redirect(new URL('/auth/reset', url.origin))
  }
  let next = safeRequestedNext || '/dashboard'

  if (!safeRequestedNext) {
    if (user) {
      const { data: profile } = await sb
        .from('profiles')
        .select('onboarding_completed_at')
        .eq('id', user.id)
        .maybeSingle()
      if (!profile?.onboarding_completed_at) next = '/onboarding'
    }
  }

  return NextResponse.redirect(new URL(next, url.origin))
}
