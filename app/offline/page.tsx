/**
 * Shown when a page is opened with no connection and nothing cached. Deliberately plain: no data,
 * no scripts to fetch — the app itself keeps working offline once it has been opened.
 */
export const metadata = { title: 'Offline' };

export default function Offline() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      <p className="text-5xl" aria-hidden>
        📶
      </p>
      <h1 className="mt-4 text-xl font-bold">You&rsquo;re offline</h1>
      <p className="mt-2 text-sm text-zinc-500">
        This page hasn&rsquo;t been opened on this device yet, so there&rsquo;s nothing to show. Anything you were
        logging is safe — it syncs as soon as you&rsquo;re back online.
      </p>
    </main>
  );
}
