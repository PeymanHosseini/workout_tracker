import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { AUTH_COOKIE_NAME } from './cookie';

/**
 * Server client for React Server Components and route handlers. The session lives in
 * httpOnly cookies, never in localStorage, so an XSS can't lift the token.
 *
 * SUPABASE_INTERNAL_URL lets the server reach Supabase on a different host than the
 * browser does (in Docker the browser uses 127.0.0.1, the container uses host.docker.internal).
 */
export function createClient() {
  const cookieStore = cookies();

  return createServerClient(
    // `||`, not `??`: an empty value (a hosted deploy that defines it but leaves it blank)
    // must fall back to the public URL rather than become an invalid one.
    process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { name: AUTH_COOKIE_NAME },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component: middleware refreshes the session instead.
          }
        },
      },
    },
  );
}
