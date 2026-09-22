# Putting it online, and on your phone

The app is built to be installed from the browser: once it's deployed, Safari's **Add to Home
Screen** gives it an icon, a full-screen window and an offline shell. No Apple account, no App
Store, no review.

Everything below is done once, takes about an hour, and costs nothing at this size.

---

## The order to do it in

1. Create the Supabase project and **push the schema** — §1.
2. Deploy the app on Vercel with the project's keys — §2.
3. Come back to Supabase and point sign-in at the deployed address — §3.
4. Install it on your phone — §4.

§3 needs the address Vercel gives you, which is why it comes after the deploy.

---

## 1. The database (Supabase)

1. Create a project at [supabase.com](https://supabase.com) — the free tier is plenty. Keep the
   database password it asks you to set; the next step needs it.
2. Push the schema from this repo:

   ```bash
   npx supabase login                               # opens a browser
   npx supabase link --project-ref <project-ref>    # asks for the database password
   npx supabase db push                             # applies supabase/migrations
   ```

   The project ref is the part before `.supabase.co` in your project URL. The local database had
   these migrations applied by hand, so `supabase migration up` complains here; `db push` against a
   fresh remote project is the right command.

   Check it worked: **Table Editor** should list `entries`, `profiles`, `archived_weeks`,
   `exercises`, `routines`, `routine_exercises`, `workouts`, `workout_exercises`, `workout_sets`.

3. Under **Project Settings → API**, copy the **Project URL** and the **anon** key — step 2 needs
   both. The `service_role` key stays there: it must never reach the app or this repo.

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
   | `NEXT_PUBLIC_SUPABASE_URL` | the Project URL from §1.3 |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the anon key from §1.3 |

   Do **not** set `SUPABASE_INTERNAL_URL` — that only exists so the local Docker container can
   reach Supabase on a different host.
4. Deploy. Note the address it gives you (`something.vercel.app`), and add a custom domain now if
   you want one: the icon on a home screen keeps whatever address it was installed from.

---

## 3. Point sign-in at the deployed app (Supabase again)

1. **Authentication → URL Configuration**: set the site URL to the address from §2.4 and add it to
   the redirect list. Without this the emailed sign-in link bounces.
2. **Authentication → Emails**: paste the subject and body from `supabase/config.toml` and
   `supabase/templates/magic_link.html`, so the email matches the app and carries the code.
3. **Sign-in email:** Supabase's built-in sender is rate-limited and meant for testing. Before your
   friends join, add your own SMTP under **Authentication → SMTP** — Resend, Postmark and similar
   have free tiers — or sign-in codes will quietly stop arriving.
4. **Who can sign up:** signups are open by default. For a private app, turn **Allow new users to
   sign up** off in **Authentication → Providers → Email** and add accounts yourself.

---

## 4. On the iPhone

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

## 5. Worth checking after the first deploy

- Sign in on a phone, log a set, close the app, reopen it — the workout should still be there.
- Turn on airplane mode and open the app — it should load and keep logging.
- Open it on a second device mid-workout — it should offer the same session.
- In the browser's dev tools, **Application → Manifest** should show the icons with no warnings,
  and **Service Workers** should list `sw.js` as activated.

---

## 6. When you outgrow the free tiers

Supabase Pro (~$25/month) and Vercel Pro (~$20/month) cover a couple of thousand people for an app
this size; see the table in [ROADMAP.md](ROADMAP.md). Before opening it up more widely: database
backups, sign-in rate limits, a privacy policy and account deletion.
