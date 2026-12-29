import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname
  const publicBillPreview = ['GET','HEAD'].includes(request.method) && /^\/bill-preview\/1[0-9]{2}\/(hr|s|hjres|sjres|hconres|sconres|hres|sres)\/[1-9]\d{0,6}$/.test(path)
  const publicRoute = publicBillPreview || path === '/auth' || path === '/auth/callback' || path === '/auth/callback/oauth' || path === '/auth/demo-notice' || path === '/api/health' || path === '/api/cron/demo-personas'
  let response = NextResponse.next({ request })
  if (publicRoute) return withSecurityHeaders(response)

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  let registered = false
  let needsMfa = false
  if (url && key) {
    try {
      const supabase = createServerClient(url, key, {
        cookies: {
          getAll() { return request.cookies.getAll() },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
            response = NextResponse.next({ request })
            cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
          },
        },
      })
      const { data: { user }, error } = await supabase.auth.getUser()
      registered = !error && !!user && !user.is_anonymous && !!user.email_confirmed_at
      if (registered && path !== '/auth/security') {
        needsMfa = true
        const { data, error: mfaError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
        needsMfa = !!mfaError || (data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2')
      }
    } catch {
      // Fail closed when the authentication service cannot verify the session.
    }
  }

  if (!registered) {
    const destination = request.nextUrl.clone()
    destination.pathname = '/auth'
    destination.search = ''
    if (path !== '/') destination.searchParams.set('next', path + request.nextUrl.search)
    const denied = path.startsWith('/api/')
      ? NextResponse.json({ message: 'Register or sign in to use CivicRaise.' }, { status: 401 })
      : NextResponse.redirect(destination, 303)
    response.cookies.getAll().forEach(cookie => denied.cookies.set(cookie))
    denied.headers.set('Cache-Control', 'private, no-store')
    return withSecurityHeaders(denied)
  }

  if (needsMfa) {
    const destination = request.nextUrl.clone()
    destination.pathname = '/auth/security'
    destination.search = ''
    destination.searchParams.set('next', path + request.nextUrl.search)
    const denied = path.startsWith('/api/')
      ? NextResponse.json({message:'Complete two-factor verification.'}, {status:403})
      : NextResponse.redirect(destination,303)
    response.cookies.getAll().forEach(cookie=>denied.cookies.set(cookie))
    denied.headers.set('Cache-Control','private, no-store')
    return withSecurityHeaders(denied)
  }
  response.headers.set('Cache-Control', 'private, no-store')
  return withSecurityHeaders(response)
}

// Apply headers to protected and public responses, including auth redirects.
function withSecurityHeaders(response: NextResponse) {
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('Referrer-Policy', 'no-referrer')
  return response
}

export const config = {
  // Exclude only actual static resources, not arbitrary protected paths ending in an image suffix.
  matcher: ['/((?!_next/static/|_next/image|favicon.ico$|images/).*)'],
}
