/**
 * Gives a read a deadline.
 *
 * A request made with no connection doesn't always fail: the Supabase client can sit waiting for
 * a session refresh that will never arrive, which left the app on its loading placeholder forever
 * in a gym with no signal. Every read goes through this, so a stall is reported as a failure and
 * the caller falls back to what it has on the device.
 *
 * Writes are deliberately not wrapped: they're queued and retried, and a slow write that
 * eventually lands is better than one abandoned halfway.
 */
export const READ_TIMEOUT_MS = 6000;

export class TimeoutError extends Error {
  constructor(what: string) {
    super(`${what} timed out`);
    this.name = 'TimeoutError';
  }
}

export function withTimeout<T>(work: Promise<T>, what: string, ms: number = READ_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError(what)), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
