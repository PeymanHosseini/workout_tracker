# Fitness Tracker

Nutrition, body weight and training in one app. Shown as *Fitness Tracker* for now — a placeholder
until the real name is chosen; the repo and the saved-data keys still say `cut-tracker`.

**Nutrition**

- Day-by-day logging of burn, eat, carbs, fat, protein — blank means "not tracked", never zero
- Weigh in any day; the weight chart shows a 7-day moving average
- Swipe the calendar back through past weeks and edit any day; History lists them by month
- Goal: target weight, measured rate of loss, and a projected finish date
- Estimated real maintenance calories (TDEE) from your own intake vs the scale

**Workout**

- Routines, and a searchable catalogue of ~870 exercises with pictures (free-exercise-db)
- Log a session: previous weights and reps in view, warm-up / drop / failure sets, per-exercise
  notes, and a rest timer that beeps when it's over
- A session you forgot can be logged for an earlier day from the week strip
- History by week with a calendar of training days
- Training progress: volume per week, how often each muscle group is trained, and per-exercise
  progress (estimated 1RM, top weight, volume)

**Both**

- Accounts: sign in by email, each user sees only their own data
- Four languages: English, German, Spanish, Turkish
- Works offline — entries and the workout you're logging stay on the device and sync later; a
  workout in progress can be picked up on another device

Stack: Next.js 14 (App Router) · TypeScript · Tailwind · Recharts · Supabase (Postgres + auth).

Live at <https://workout-tracker-mu-lac.vercel.app> (Vercel + hosted Supabase). On an iPhone,
Safari's **Add to Home Screen** gives it an icon, a full-screen window and an offline shell — how
it was set up, and how to fix it when it breaks, is in **[DEPLOY.md](DEPLOY.md)**.

**New to the code? Read [ARCHITECTURE.md](ARCHITECTURE.md)** — it explains each layer, how data
flows, and where to look when something breaks.

## Run it locally

You need Docker running (Supabase runs in containers).

```bash
# 1. Start Postgres + auth + mail catcher
npx supabase start          # prints the API URL and anon key

# 2. Point the app at it — create .env.local:
#    NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
#    NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key from step 1>
#    SUPABASE_INTERNAL_URL=http://host.docker.internal:54321   # only needed when the app runs in Docker

# 3. Start the app
npm install && npm run dev        # or: docker compose up --build -d
```

Open http://localhost:3000, enter any email, then read the sign-in code at
**http://127.0.0.1:54324** (the local mail catcher — no real email is sent).

| What | Where |
| --- | --- |
| App | http://localhost:3000 |
| Supabase API | http://127.0.0.1:54321 |
| Postgres | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| Sign-in emails | http://127.0.0.1:54324 |

## Commands

```bash
npm run dev          # dev server
npx tsc --noEmit     # typecheck (use this, not `npm run build`, while Docker is up)
npx supabase start   # local database + auth
npx supabase stop    # stop them
npx supabase db reset # re-apply migrations from scratch (wipes local data)

node scripts/build-exercise-catalog.mjs   # refresh the bundled exercise catalogue
```

Migrations here were applied by hand (`docker exec -i supabase_db_cut-tracker psql -U postgres -1 <
file.sql`), so `supabase migration up` doesn't know about them and will try to re-run the first one.

When `package.json` changes, rebuild the container **and** renew its volume, or the new packages
stay invisible inside it:

```bash
docker compose up --build -d --renew-anon-volumes
```

## Moving your data in

Data entered before accounts existed lives in your browser's localStorage. Export it from the
⋯ menu (**Export all data**), then sign in and use **Import backup**.

## What's next

Not deployed anywhere yet, no iOS app, no automated tests. What is planned, and in what order, is
in **[ROADMAP.md](ROADMAP.md)**.
