# Putting it online, and on your phone

The app is built to be installed from the browser: once it's deployed, Safari's **Add to Home
Screen** gives it an icon, a full-screen window and an offline shell. No Apple account, no App
Store, no review.

Everything below is done once, takes about an hour, and costs nothing at this size.

---

## 1. A hosted database (Supabase)

1. Create a project at [supabase.com](https://supabase.com) — the free tier is plenty. Note the
   database password it gives you.
2. From this repo, push the schema:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push          # applies everything in supabase/migrations
   ```

   The local database had these migrations applied by hand, so `supabase migration up` complains
   here; `db push` against a fresh remote project is the right command.
3. In the dashboard under **Project Settings → API**, copy the **Project URL** and the **anon**
   key. The `service_role` key stays there — it must never reach the app or this repo.
4. Under **Authentication → URL Configuration**, set the site URL to your app's address (below)
   and add it to the redirect list, otherwise the emailed sign-in link bounces.
5. Under **Authentication → Emails**, paste the subject and body from `supabase/config.toml` and
   `supabase/templates/magic_link.html` so the code email matches the app.

**Sign-in emails:** Supabase's built-in sender is rate-limited and meant for testing. Before your
friends join, add your own SMTP under **Authentication → SMTP** — Resend, Postmark or similar have
free tiers — or sign-in codes will silently stop arriving.

**Who can sign up:** signups are open by default. For a private app, turn **Allow new users to sign
up** off in **Authentication → Providers → Email** and add accounts yourself.

---

## 2. The app (Vercel)

1. Push this repo to GitHub (it has no remote yet):

   ```bash
   gh repo create <name> --private --source=. --push       # or add a remote by hand
   ```

2. Import it at [vercel.com](https://vercel.com) — it detects Next.js, no settings to change.
3. Add two environment variables (Production *and* Preview):

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | the Project URL from step 1 |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the anon key from step 1 |

   Do **not** set `SUPABASE_INTERNAL_URL` — that only exists so the local Docker container can
   reach Supabase on a different host.
4. Deploy, then go back to Supabase and put the resulting URL into the auth settings from step 1.4.

A custom domain is optional, but worth it before anyone adds the app to a home screen: the icon
keeps whatever address it was installed from.

---

## 3. On the iPhone

1. Open the app's address in **Safari** (not Chrome — only Safari can install on iOS).
2. Sign in, so the app is the first thing the icon opens.
3. **Share → Add to Home Screen → Add.**

You get the app icon, a full-screen window with no browser bars, and a splash screen in your
colour. It keeps working without a connection: the day you're logging, the workout in progress and
the exercise pictures are all on the device, and sync when you're back.

**For friends:** send them the address, they repeat the three steps above. They'll each need a
sign-in email, so do the SMTP step first.

**What iOS still doesn't do for an installed web app:** no App Store listing, notifications need
the app to have been added to the home screen (and are best-effort), and iOS may clear the local
cache if the app goes unused for weeks — harmless here, since everything is on the server too.

---

## 4. Worth checking after the first deploy

- Sign in on a phone, log a set, close the app, reopen it — the workout should still be there.
- Turn on airplane mode and open the app — it should load and keep logging.
- Open it on a second device mid-workout — it should offer the same session.
- In the browser's dev tools, **Application → Manifest** should show the icons with no warnings,
  and **Service Workers** should list `sw.js` as activated.

---

## 5. When you outgrow the free tiers

Supabase Pro (~$25/month) and Vercel Pro (~$20/month) cover a couple of thousand people for an app
this size; see the table in [ROADMAP.md](ROADMAP.md). Before opening it up more widely: database
backups, sign-in rate limits, a privacy policy and account deletion.
