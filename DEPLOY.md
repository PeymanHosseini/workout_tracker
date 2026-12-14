# Putting it online, and on your phone

**Live:** <https://workout-tracker-mu-lac.vercel.app> · database `uhxbkjvogxxwdbtapmds` (Supabase,
eu-west-1) · code <https://github.com/PeymanHosseini/workout_tracker>

The app is built to be installed from the browser: once it's deployed, Safari's **Add to Home
Screen** gives it an icon, a full-screen window and an offline shell. No Apple account, no App
Store, no review.

Everything below is done once, takes about an hour, and costs nothing at this size.

---

## What these two services are

The app is one thing split across two hosts, because they do different jobs:

- **Vercel serves the app** — the pages, the JavaScript, the icons. Every push to `main` builds it
  again and publishes it. It holds no data of yours; wipe it and nothing is lost but the address.
- **Supabase is the database and the sign-in** — your days, weights, routines and workouts, plus
  the emails with the six-digit code. It's a hosted Postgres with an HTTP API in front, so the app
  in your browser talks to it directly.

They're connected by two values (§1.3) that Vercel hands the app at build time: *where* the
database is, and a public key that lets a signed-out visitor do nothing but ask to sign in. Who
may read or write each row is decided inside the database (§ RLS in ARCHITECTURE.md), not by the
app — which is why the browser is allowed to talk to it directly.

Locally, `npx supabase start` runs the same Postgres and sign-in service in Docker, so development
never touches the hosted copy.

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
   the redirect list.

   **Write full addresses, with `https://`.** `workout-tracker-mu-lac.vercel.app` is not a URL as
   far as Supabase is concerned, and the sign-in link then fails with
   `{"error":"requested path is invalid"}`:

   | Field | Value |
   | --- | --- |
   | Site URL | `https://workout-tracker-mu-lac.vercel.app` |
   | Redirect URLs | `https://workout-tracker-mu-lac.vercel.app/**` |

   Add `http://localhost:3000/**` to the redirect list too, so local sign-in keeps working.
2. **Authentication → Emails**: paste the subject and body from `supabase/config.toml` and
   `supabase/templates/magic_link.html`, so the email matches the app and carries the code.
3. **Sign-in email:** the built-in sender allows only a couple of messages an hour, and then every
   attempt answers `Email rate limit exceeded` — it exists for testing, not for use. Add your own
   sender under **Authentication → SMTP**. Ones that need no domain of your own:

   | Provider | Free | Sender | Host / port |
   | --- | --- | --- | --- |
   | Brevo | 300/day | any address you verify | `smtp-relay.brevo.com` : 587 |
   | Gmail | ~500/day | your Gmail address | `smtp.gmail.com` : 587, an [app password](https://myaccount.google.com/apppasswords), not your normal one |
   | Resend / Postmark | 100–3000/mo | needs a domain you own | see their docs |

   Paste the credentials in the dashboard — they're secrets and don't belong in this repo. Then
   raise **Authentication → Rate Limits → Emails sent per hour** (30 is plenty for a few people).

4. **Production auth settings live in `supabase/config.toml`**, under `[remotes.production]`: the
   site URL, the redirect list, the code length and the email template. Apply them with:

   ```bash
   npx supabase config diff --project-ref <ref>   # always look first
   npx supabase config push --project-ref <ref>
   ```

   `config push` applies the *whole* file, not only the auth part, which is why that block also
   pins a few unrelated settings to what the project already has. Read the diff before pushing.
5. **Who can sign up:** signups are open by default. For a private app, turn **Allow new users to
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

## 4b. Shipping a change that needs a migration

Apply the migration **before** the code that uses it reaches Vercel, or the live app calls a
function that doesn't exist yet: `npx supabase db push`, then merge to `main`. The Apple Health
change (`20261214000000_apple_health.sql`) is one of these — every Nutrition save goes through
its `patch_entries` function.

## 5. When something goes wrong

| What you see | What it means | Fix |
| --- | --- | --- |
| `{"error":"requested path is invalid"}` after clicking the email link | Site URL / redirect URL isn't a full address | Put `https://` in front of both (§3.1) |
| `Email rate limit exceeded`, or no code arrives | The built-in sender allows ~2 an hour | Wait an hour, or add your own SMTP (§3.3) |
| Clicking the email link lands back on sign-in with a notice | The link is single use, and mail scanners follow it first | Type the code from the same email instead — it isn't consumed by scanners |
| The code is longer than the app suggests | The project's OTP length (8 by default) differs from the app's wording | The app accepts any length; set `otp_length` with a config push (§3.4) to make it six |
| Signed in, but the app is empty and won't save | The app can't reach the database | Check the two environment variables on Vercel (§2.3), then redeploy |
| "Failed to fetch" in the browser console | Same as above, usually a typo in the Supabase URL | §2.3 |
| The deploy fails on Vercel | Usually a type error — the build runs `tsc` | Run `npx tsc --noEmit` locally, fix, push again |

---

## 6. Worth checking after the first deploy

- Sign in on a phone, log a set, close the app, reopen it — the workout should still be there.
- Turn on airplane mode and open the app — it should load and keep logging.
- Open it on a second device mid-workout — it should offer the same session.
- In the browser's dev tools, **Application → Manifest** should show the icons with no warnings,
  and **Service Workers** should list `sw.js` as activated.

---

## 7. When you outgrow the free tiers

Supabase Pro (~$25/month) and Vercel Pro (~$20/month) cover a couple of thousand people for an app
this size; see the table in [ROADMAP.md](ROADMAP.md). Before opening it up more widely: database
backups, sign-in rate limits, a privacy policy and account deletion.
