import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_COOKIE_NAME } from './lib/supabase/cookie';

/**
 * Refreshes the auth cookie on every request and keeps signed-out visitors off the app.
 * This is a convenience gate only — the real protection is RLS in the database, which
 * applies even if a request slips past here.
 */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    // `||`, not `??`: an empty value (a hosted deploy that defines it but leaves it blank)
    // must fall back to the public URL rather than become an invalid one.
    process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { name: AUTH_COOKIE_NAME },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, searchParams } = request.nextUrl;
  const isAuthRoute = pathname.startsWith('/login') || pathname.startsWith('/auth');

  // Some email templates send the link to the site root carrying `?code=`; that's a sign-in to
  // finish, not a visit to the app.
  if (pathname === '/' && searchParams.has('code')) {
    const url = request.nextUrl.clone();
    url.pathname = '/auth/confirm';
    return NextResponse.redirect(url);
  }

  if (!user && !isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  if (user && pathname.startsWith('/login')) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  /*
   * Everything except the files a home-screen install needs before anyone signs in: the manifest,
   * the service worker, the icons and the offline page. Redirecting those to /login would make the
   * app un-installable and leave it with no offline shell. Also not the Apple Health endpoint: the
   * phone posts there with a sync key, not a session.
   */
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline|icons/|api/health/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
