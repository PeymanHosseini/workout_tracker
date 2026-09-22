import { type EmailOtpType } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { type NextRequest } from 'next/server';
import { createClient } from '../../../lib/supabase/server';

/**
 * Landing point for the sign-in link in the email.
 *
 * Supabase sends one of two shapes depending on the template: a `token_hash` to verify, or a
 * `code` to exchange. Both are accepted, so changing the email template can't break signing in.
 *
 * A link is single use, and mail scanners and browsers follow links before you do — so a failure
 * here usually means "already used", not "wrong". The code in the same email always works.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const token_hash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const code = searchParams.get('code');
  const supabase = createClient();

  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) redirect('/');
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) redirect('/');
  }

  redirect('/login?error=link');
}
