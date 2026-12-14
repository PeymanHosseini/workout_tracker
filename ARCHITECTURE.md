# How the tracker works

A plain-language tour of the app: what each part does, how data moves, and where to look when
something misbehaves. No prior knowledge of the codebase assumed.

The app has two halves that share one account and one look: **Nutrition** (what you ate and
weighed, day by day) and **Workout** (routines, logging a session, training progress). *Fitness
Tracker* is a placeholder name; the repo and the storage keys still say `cut-tracker`, and renaming
those would orphan saved data.

---

## 1. The big picture

Three things are running:

```
   Your browser                 Next.js (the app)              Supabase (Docker)
┌────────────────┐          ┌──────────────────────┐        ┌────────────────────┐
│ React screens  │  HTTP    │ Pages + middleware   │        │ Postgres  (data)   │
│ localStorage   │ ───────► │ (auth check, render) │        │ GoTrue    (login)  │
│ (offline cache)│          └──────────────────────┘        │ Mailpit   (emails) │
└───────┬────────┘                                          └─────────▲──────────┘
        │                                                             │
        └──────────── reads/writes your rows directly ────────────────┘
                       (browser → Supabase, protected by RLS)
```

The important and slightly unusual bit: **the browser talks to the database directly.** There is no
API layer of ours in between. That's safe because Postgres itself enforces who can see what (see
§6). Next.js serves the pages and checks you're signed in; it doesn't proxy your data.

---

## 2. The layers, and the one rule

```
app/            → routing and the auth gate        (thin)
components/     → what you see and click            (no business logic)
lib/calc.ts     → all the maths                     (pure functions, no React, no network)
lib/*store*.ts  → where data is kept                (localStorage / Postgres / offline wrapper)
supabase/       → database schema and config
```

**The rule:** calculations live in `lib/calc.ts` and never touch React or the network. Components
display things and pass callbacks up. That's why the same maths works on the live week, on archived
weeks, and would work in an iOS app.

### What each file does

| File | Responsibility |
| --- | --- |
| `app/page.tsx` | Server-side: is there a session? If not → `/login`. Otherwise render the app. |
| `app/login/page.tsx` | The sign-in screen |
| `app/auth/confirm/route.ts` | Where the emailed sign-in **link** lands |
| `middleware.ts` | Refreshes the session cookie on every request; redirects signed-out visitors |
| `components/TrackerApp.tsx` | Holds all state, loads/saves, header, tab switching |
| `components/WeekTab.tsx` | Nutrition tab: swipeable week calendar (‹ › or swipe), editor for the selected day — current or archived — and the visible week's summary |
| `components/NumberInput.tsx` | Every number box. A text input that only ever holds digits and one decimal point |
| `components/Dropdown.tsx` | Select that opens under its button; rendered into `<body>` so the panel can't clip it |
| `components/ProgressTab.tsx` | Progress tab: goal, 4 key numbers, weight chart, History (archived weeks by month) |
| `components/WorkoutTab.tsx` | Workout tab: week strip, the chosen day, routines, history (only when signed in) |
| `components/RoutineEditor.tsx` | Edit a routine as a draft: name, notes, exercises with sets and rest; saved in one go |
| `components/ExercisePicker.tsx` | Search the picture catalogue, pick several at once, or create your own |
| `components/SetMenu.tsx` | The set number: working / warm-up / drop / failure, and remove |
| `components/ExerciseNote.tsx` | A note on one exercise, in the workout and in the routine editor |
| `components/ActiveWorkout.tsx` | Logging a workout: clock, sets with previous values, rest timer with −/+15 s |
| `components/WorkoutHistory.tsx` | Calendar of training days plus past workouts by week; each opens to show its sets |
| `components/TrainingProgress.tsx` | Progress → Training: volume per week, muscle-group frequency, per-exercise progress |
| `components/WorkoutCalendar.tsx` | Week strip on the Workout tab: which days were trained, and logging a forgotten one |
| `components/ExerciseThumb.tsx` | Exercise pictures (free-exercise-db), with a start/end viewer |
| `components/GoalCard.tsx` | Target weight, progress, projected date |
| `components/SettingsPanel.tsx` | Slide-over from the avatar: account, theme, language, week start, data, sign out |
| `components/ui.tsx` | Small shared pieces (buttons, cards, toast) |
| `lib/calc.ts` | **All** the maths: averages, archiving, trends, TDEE, goal projection |
| `lib/types.ts` | Shared type definitions |
| `lib/constants.ts` | Storage key, day names, colours, `KCAL_PER_KG` (7700) |
| `lib/storage.ts` | The `TrackerStore` interface + the browser-only store |
| `lib/supabase-store.ts` | The Postgres-backed store (per-day writes) |
| `lib/offline-store.ts` | Wraps a store with a local cache + retry |
| `lib/workout-store.ts` | Exercises, routines and workouts in Postgres — one call per change |
| `lib/workout-sync.ts` | Converts workout rows ⇄ app types |
| `lib/use-workout-library.ts` | Exercises and routines: loaded when the tab first opens, cached for offline reads |
| `lib/use-workout-session.ts` | The workout in progress: stored on the device, mirrored to the server so another device can resume it, uploaded on Finish (retried when back online) |
| `lib/sync.ts` | Converts app state ⇄ database rows, and works out what changed |
| `lib/use-finished-workouts.ts` | Every finished workout — history, its calendar, the Training charts |
| `lib/exercise-catalog.ts` | The bundled catalogue of ~870 exercises and their picture URLs |
| `scripts/build-exercise-catalog.mjs` | Rebuilds that catalogue from free-exercise-db (pinned commit) |
| `lib/health-import.ts` | Reads what the iPhone sends from Apple Health into one record per day |
| `lib/health-store.ts` | Settings → Apple Health: resting kcal and sync keys |
| `app/api/health/ingest/route.ts` | Where the iPhone posts Apple Health data, with a sync key |
| `components/HealthSync.tsx` | The Apple Health group in Settings |
| `supabase/migrations/` | The database schema (tables, rules, indexes) |

---

## 3. How data is shaped

**In the app**, a day is a `DayRow` and every number is a *string* — exactly what you typed:

```ts
{ day: 'Monday', date: '2026-09-14', burn: '2600', eat: '1900',
  protein: '', carb: '', fat: '', weight: '' }
```

An empty string means **not tracked**. This matters more than it looks: a blank day is skipped when
averaging, while a zero would drag every average down. `toNum('')` returns `null`, and every
average skips nulls. If you ever see averages mysteriously drop, suspect something turning a blank
into a `0`.

**In the database**, the same day is one row, and untracked fields are `NULL`:

| user_id | date | burn | eat | protein | carb | fat | weight |
| --- | --- | --- | --- | --- | --- | --- | --- |
| a1b2… | 2026-09-14 | 2600 | 1900 | NULL | NULL | NULL | NULL |

Three tables:

- **`entries`** — one row per user per day. The source of truth for everything you logged.
- **`archived_weeks`** — only the boundaries of a week you archived (start date, end date, when).
  The days themselves are read back from `entries`.
- **`profiles`** — one row per user: goal, week start day, view preference, last backup time.

Weeks and months are therefore *questions asked of dates*, not stored objects. That's why the same
day can never be counted twice, and why History can group weeks by month without storing months.

**Training** lives in five more tables, split the same way — a plan, and what actually happened:

```
exercises ─┬─ routine_exercises ── routines        the plan
           └─ workout_exercises ── workouts        what you did
                     └─ workout_sets               one row per set
```

- **`exercises`** — your exercise list. `catalog_id` links one to the bundled picture catalogue
  (free-exercise-db); a custom exercise simply has none.
- **`routines` / `routine_exercises`** — a session template: which exercises, in which order, how
  many sets, how long to rest.
- **`workouts` / `workout_exercises` / `workout_sets`** — the log. One row per set, with `kind`
  (working, warm-up, drop, failure). A blank weight stays `NULL`, exactly like an untracked day: a
  bodyweight set has no weight and must never be averaged as zero.

A workout with `finished_at NULL` is *in progress*. A partial unique index allows only one of those
per user, which is what makes "carry on from another device" safe.

---

## 4. What happens when you log a workout

```
Start (from a routine, empty, or for a day you forgot)
  → the whole session is written to localStorage on every change   ← a gym with no signal is fine
  → ~2.5s after the last change it is also mirrored to Postgres (finished_at NULL)
       └─ another device with no session of its own picks it up on load
  → tick a set  → rest countdown starts (beeps and vibrates when it's over)
  → Finish      → save_workout() writes the workout, its exercises and its sets in one transaction
```

The set values you see while logging come from `last_performance()`: the completed working sets of
the last finished workout with that exercise, shown as "Previous" and offered when you tick a blank
set. Nothing is ever filled in behind your back — an untouched set stays blank.

Three rules keep the copies honest:

1. **Saving is idempotent.** The workout's id comes from the device, so a retry after a lost
   response replaces the workout instead of adding a second one.
2. **A finished workout can't be un-finished.** A device still mirroring an older copy is refused by
   `save_workout`, so finishing on your phone survives a laptop left open on the same session.
3. **Discarding deletes the mirrored copy**, and ids dropped on this device are never adopted back.

If the mirror fails because another device is already mid-workout (`23505` from that unique index),
this device keeps logging locally and says so; finishing still works.

**Warm-ups don't count.** `isWorkingSet` — ticked, and not a warm-up — is what every total, record,
chart and "Previous" is built from, so a 40 kg warm-up never dilutes your numbers.

---

## 5. What happens when you type a number

```
You type 1900 in "Eat"
  → React state updates, the screen re-renders instantly
  → a 400ms timer starts (so typing doesn't fire a write per keystroke)
  → store.save(snapshot)
       ├─ offline-store: write the whole snapshot to localStorage cache   ← never lost
       └─ supabase-store: compare with what the server already has
              → only the changed day is sent   (editing Tuesday = 1 row)
  → badge shows "Saving…", then nothing when it's synced
```

If the network is down: the cache still has it, the badge says **Offline**, and the write is retried
when the browser reports it's back online. Several offline edits collapse into one write.

Two safety rules worth knowing, both in `lib/offline-store.ts` and `TrackerApp.tsx`:

1. **If loading fails and there's no cache, the app refuses to save.** Otherwise an empty screen
   would be written over your real data.
2. **Deletes are withheld when the app doesn't know the server's state.** It can't tell "I deleted
   this day" from "another device added it", and losing a day is worse than keeping a stale one.

---

## 6. What happens when you sign in

```
Enter email → Supabase emails a 6-digit code and a link
  → you type the code (or click the link → /auth/confirm)
  → Supabase verifies it and sets session cookies (httpOnly — scripts can't read them)
  → a trigger creates your profiles row automatically, if it's your first time
  → middleware.ts refreshes those cookies on every request
  → app/page.tsx sees a user and renders the tracker
```

You stay signed in indefinitely: the access token lasts an hour and refreshes silently. Signing out
clears the cookies **and** the local cache on that device.

Locally, no real email leaves your machine — read it at http://127.0.0.1:54324.

---

## 7. Why one user can't see another's data

Each table has a **row-level security** policy:

```sql
create policy "own entries" on entries
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
```

`auth.uid()` is the signed-in user, taken from their token. Postgres applies this to *every* query,
so even a query that forgot its `WHERE` clause returns only your rows, and an attempt to write a row
belonging to someone else is rejected (error `42501`). This is why the browser can talk to the
database directly and why a mistake in app code can't leak data.

The `service_role` key bypasses all of this. It must never appear in client code, in the repo, or in
a browser — only `NEXT_PUBLIC_SUPABASE_ANON_KEY` belongs there.

Deleting an account cascades: all entries, weeks and the profile go with it.

---

## 8. Infrastructure

| Container | Port | What it is |
| --- | --- | --- |
| `cut-tracker-cut-tracker-1` | 3000 | The Next.js app (source live-mounted, hot reload) |
| `supabase_db_*` | 54322 | Postgres — your actual data |
| `supabase_auth_*` | via 54321 | Sign-in service (GoTrue) |
| `supabase_rest_*` | via 54321 | The HTTP API over Postgres (PostgREST) |
| `supabase_kong_*` | 54321 | Gateway in front of the above |
| `supabase_inbucket_*` | 54324 | Mail catcher for local sign-in emails |

Studio, storage and analytics are switched off in `supabase/config.toml` — they failed health
checks locally and nothing here uses them.

Inspect the data directly:

```bash
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres
\dt                                  # list tables
select * from entries order by date desc limit 10;
select count(*) from auth.users;
```

---

## 9. When something breaks

| Symptom | Most likely cause | Where to look |
| --- | --- | --- |
| Averages look too low | A blank cell became `0` somewhere | `toNum` / `average` in `lib/calc.ts` |
| A day shows data you didn't enter | Something pre-filled a value | Search for assignments to `.weight` / `.eat` |
| Today's card missing | The week's dates don't include today | `todayIndex` in `WeekTab.tsx` |
| Changes don't stick after reload | Save failing, or load failed and saving is blocked | Console + `TrackerApp.tsx` load/save effects |
| Badge stuck on "Offline" | Server unreachable or a write erroring | Network tab; `lib/offline-store.ts` |
| Empty app after signing in | The store returned nothing | `lib/supabase-store.ts` `load()`, then check rows in psql |
| Correct code accepted, but bounced back to `/login` | Browser and server disagree on the session cookie name | `lib/supabase/cookie.ts` — one pinned name must be used by all three clients |
| Dashboard 500s or fails right after sign-in | A browser-only API (`window`, `localStorage`) touched while the server renders | The component body — move it into `useEffect` or guard with `typeof window === 'undefined'` |
| A number box won't accept what you type | Browser-specific `type="number"` behaviour | Use `NumberInput`; check `sanitizeNumber` in `lib/calc.ts` |
| A red outline around a number | Value outside `FIELD_RULES` (e.g. weight under 20) — it isn't saved until valid | `lib/constants.ts` |
| `JWT issued at future` in the browser | The API briefly rejected a just-issued token | `readRowsWithRetry` in `lib/supabase-store.ts` retries the first load |
| An imported backup's current week is ignored | `rowHasData` counts a *date* as data, and fresh weeks are pre-dated | Use `rowHasValues` for "is this week empty?" checks |
| An exercise shows a letter instead of a picture | It has no catalogue link (a custom exercise), or the picture failed to load | `resolveCatalogId` in `lib/calc.ts`; the CDN URL in `lib/exercise-catalog.ts` |
| A workout won't appear on another device | It only mirrors a couple of seconds after the last change, and never while another device is mid-workout | The line above the clock; `syncState` in `lib/use-workout-session.ts` |
| Totals look too high | A warm-up got counted | `isWorkingSet` in `lib/calc.ts` |
| No sign-in email arrives | Locally none is sent — it's captured, not delivered | http://127.0.0.1:54324 |
| "row-level security policy" error | Writing a row whose `user_id` isn't you | The policy in `supabase/migrations/` |
| `JWT issued at future` | Container clock drift (often after the Mac sleeps) | `docker restart supabase_auth_* supabase_rest_*` |
| "Module not found" after installing a package | Container kept its old `node_modules` volume | `docker compose up --build -d --renew-anon-volumes` |
| App suddenly 404s everywhere | A local `npm run build` clashed with the dev server's `.next` | `docker compose stop && rm -rf .next && docker compose start` |
| Sign-in email has no code | The magic-link template isn't applied | `[auth.email.template.magic_link]` in `supabase/config.toml` |

**General approach:** decide which layer owns the problem. Wrong *numbers* → `lib/calc.ts`. Wrong
*screen* → the tab component. Wrong *persistence* → the store files. Wrong *access* → the migration.
Because `lib/calc.ts` is pure, you can test a suspicion in seconds:

```bash
npx tsx -e "import {weekSummary} from './lib/calc'; console.log(weekSummary([...]))"
```

---

## 10. Deliberate decisions

- **Numbers stored as strings in the UI** so a half-typed value never becomes a wrong number.
- **Averages are always recomputed**, never read back from storage, so a stale stored average can't
  contradict the days it came from.
- **Days are the source of truth; weeks are ranges.** Removes double-counting by construction.
- **No API layer of ours.** RLS in the database is stronger than a `WHERE` clause we might forget.
- **Whole-snapshot state, per-day writes.** The app keeps everything in memory (a year is ~365 small
  rows), which keeps components simple, while the store narrows each save to the days that changed.

## 11. Known gaps

- Cross-device conflicts resolve per day, not per field — two devices editing the *same* day on the
  same round trip: last write wins. The same is true of a workout mirrored from two devices.
- Routines and exercises are **online-only to write**: the list is cached for the gym, but creating
  an exercise or saving a routine while offline fails with a message. Logging itself is offline-safe.
- No automated tests run on commit; the logic is pure and testable, but nothing enforces it.
- No rate limiting on sign-in; needed before public signups.
- Not deployed anywhere; the local database is disposable. See [ROADMAP.md](ROADMAP.md).

What's planned, and in what order, lives in **[ROADMAP.md](ROADMAP.md)**.
