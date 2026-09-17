/**
 * The session cookie name, pinned explicitly.
 *
 * By default supabase-js derives it from the Supabase URL's hostname, and the browser and the
 * server reach Supabase on different hosts (127.0.0.1 vs host.docker.internal inside Docker).
 * That produced two different names — `sb-127-auth-token` vs `sb-host-auth-token` — so sign-in
 * worked and the server then saw no session and redirected back to /login. Pinning one name
 * keeps both ends looking at the same cookie whatever the URL.
 */
export const AUTH_COOKIE_NAME = 'sb-cut-tracker-auth-token';
