import { createBrowserClient } from '@supabase/ssr';
import { AUTH_COOKIE_NAME } from './cookie';

/**
 * Browser client. Uses the anon key only — every table is behind RLS, so this key
 * can read nothing that doesn't belong to the signed-in user. The service_role key
 * must never appear in client code.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookieOptions: { name: AUTH_COOKIE_NAME } },
  );
}
