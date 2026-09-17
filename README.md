# Cut Tracker

A calorie-deficit tracker for a cut: log what you burn and eat each day, weigh in when you feel
like it, and see whether the scale agrees with your deficit.

- Day-by-day logging of burn, eat, carbs, fat, protein — blank means "not tracked", never zero
- Weigh in any day; the weight chart shows a 7-day moving average
- Swipe the calendar back through archived weeks and edit any day; History lists them by month
- Goal: target weight, measured rate of loss, and a projected finish date
- Estimated real maintenance calories (TDEE) from your own intake vs the scale
- Accounts: sign in by email, each user sees only their own data
- Works offline — entries are kept on the device and synced when you're back

Stack: Next.js 14 (App Router) · TypeScript · Tailwind · Recharts · Supabase (Postgres + auth).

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
```

When `package.json` changes, rebuild the container **and** renew its volume, or the new packages
stay invisible inside it:

```bash
docker compose up --build -d --renew-anon-volumes
```

## Moving your data in

Data entered before accounts existed lives in your browser's localStorage. Export it from the
⋯ menu (**Export all data**), then sign in and use **Import backup**.

## Not done yet

- Hosting isn't chosen — the local stack is disposable. For production: create a Supabase project,
  `supabase db push`, and swap the two values in `.env.local`.
- No rate limiting or privacy policy yet (needed before opening signups to the public).
- No iOS app; the logic in `lib/` is deliberately portable for when that happens.
- No automated test suite — logic in `lib/` is pure and easy to test, but nothing runs on commit.
