import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname
  const publicRoute = path === '/auth' || path === '/auth/callback' || path === '/api/health'
  let response = NextResponse.next({ request })
  if (publicRoute) return response

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  let registered = false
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
    return denied
  }

  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const config = {
  // Exclude only actual static resources, not arbitrary protected paths ending in an image suffix.
  matcher: ['/((?!_next/static/|_next/image|favicon.ico$|images/).*)'],
}
