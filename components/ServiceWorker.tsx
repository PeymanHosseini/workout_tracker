'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Registers the offline shell and keeps the page you're on in it.
 *
 * Only in production: in development a worker would serve stale bundles and fight hot reload.
 */
export function ServiceWorker() {
  const pathname = usePathname();

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;

    const run = async () => {
      try {
        await navigator.serviceWorker.register('/sw.js');
        const ready = await navigator.serviceWorker.ready;
        /*
         * Ask the worker to keep this page. Signing in moves from /login to / without a page
         * load, so this runs on every route change — otherwise the app itself would never be in
         * the cache, and opening it offline would show the "offline" notice instead.
         */
        ready.active?.postMessage({ type: 'prime', url: pathname });
      } catch {
        // An unsupported or blocked worker only costs the offline shell; the app still runs.
      }
    };

    // After load, so the worker never competes with the first paint.
    if (document.readyState === 'complete') void run();
    else window.addEventListener('load', () => void run(), { once: true });
  }, [pathname]);

  return null;
}
