'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '../lib/supabase/client';
import { browserLanguage } from '../lib/i18n-context';
import { translator } from '../lib/i18n';
import { Btn } from './ui';

const inputClass =
  'w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30';

/**
 * Email sign-in with a one-time code — no passwords to store, leak, or reset.
 * The same email carries a link; the code is here for when the link opens in another browser.
 */
export function LoginForm() {
  const router = useRouter();
  const linkFailed = useSearchParams().get('error') === 'link';
  // No profile exists before sign-in, so follow the browser's language.
  const [t, setT] = useState(() => translator('en'));
  useEffect(() => setT(() => translator(browserLanguage())), []);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });

    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');

    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: 'email',
    });

    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.replace('/');
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-2xl font-bold">{t('app.name')}</h1>
      <p className="mt-1 text-sm text-zinc-500">
        {sent ? t('login.sent', { email }) : t('login.tagline')}
      </p>

      {sent && process.env.NODE_ENV === 'development' && (
        <p className="mt-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-zinc-600 dark:text-zinc-400">
          {t('login.devNotice')}{' '}
          <a
            href="http://127.0.0.1:54324"
            target="_blank"
            rel="noreferrer"
            className="text-blue-600 dark:text-blue-400 underline"
          >
            127.0.0.1:54324
          </a>
          .
        </p>
      )}

      <form onSubmit={sent ? verify : sendCode} className="mt-6 space-y-3">
        <label className="block">
          <span className="mb-1 block text-[11px] uppercase tracking-widest text-zinc-500">{t('login.email')}</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={sent}
            placeholder="you@example.com"
            className={`${inputClass} disabled:opacity-60`}
          />
        </label>

        {sent && (
          <label className="block">
            <span className="mb-1 block text-[11px] uppercase tracking-widest text-zinc-500">{t('login.code')}</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="000000"
              className={`${inputClass} tabular-nums tracking-[0.3em]`}
            />
          </label>
        )}

        {!error && linkFailed && (
          <p className="text-sm text-amber-700 dark:text-amber-400">{t('login.linkFailed')}</p>
        )}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        <Btn type="submit" variant="primary" disabled={busy} className="w-full justify-center">
          {busy ? t('login.working') : sent ? t('login.signIn') : t('login.send')}
        </Btn>

        {sent && (
          <button
            type="button"
            onClick={() => {
              setSent(false);
              setCode('');
              setError('');
            }}
            className="w-full text-center text-xs text-zinc-500 transition-colors hover:text-zinc-700 dark:hover:text-zinc-300"
          >
            {t('login.otherEmail')}
          </button>
        )}
      </form>
    </div>
  );
}
