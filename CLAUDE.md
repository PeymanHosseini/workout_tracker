# Fitness Tracker (repo: cut-tracker)

A nutrition, body-weight and workout tracker (shown as "Fitness Tracker" — a placeholder until the
final name is chosen; the repo and storage keys keep "cut-tracker"). The first tab (`Tab` 'week')
is labelled **Nutrition**. Next.js 14 (App Router) + TypeScript (strict) + Tailwind + Recharts, with
Supabase (Postgres + email sign-in) behind it. The browser talks to Postgres directly — row-level
security is what keeps accounts apart — and `localStorage` is the offline cache, plus the only home
of the workout you're currently logging until it's mirrored.

Planned work and its order: **[ROADMAP.md](ROADMAP.md)**. Going live: **[DEPLOY.md](DEPLOY.md)**. A plain-language tour of the app:
**[ARCHITECTURE.md](ARCHITECTURE.md)**.

## Commands

```bash
npm run dev      # dev server on http://localhost:3000
npm run build    # production build (also runs tsc + type checks)
npm start        # serve the production build
npm run lint     # next lint (ESLint not yet configured — will prompt)
npx tsc --noEmit # typecheck only
```

### Hosted (production)

The app is live at <https://workout-tracker-mu-lac.vercel.app>, served by Vercel from `main` on
<https://github.com/PeymanHosseini/workout_tracker>, against Supabase project
`uhxbkjvogxxwdbtapmds`. Vercel holds `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
(never `SUPABASE_INTERNAL_URL`, which is Docker-only). Schema changes reach it with
`npx supabase db push` — the CLI is linked, so a new migration file is all it takes. Supabase's
**Authentication → URL Configuration** needs full `https://` addresses or the emailed sign-in link
fails with `requested path is invalid`. See [DEPLOY.md](DEPLOY.md).

### Local Supabase (auth + Postgres)

```bash
npx supabase start          # local stack: db 54322, API 54321, mail UI 54324
npx supabase status         # URLs + anon key
npx supabase db reset       # re-apply supabase/migrations from scratch
npx supabase stop
```

`studio`, `storage` and `analytics` are disabled in `supabase/config.toml` — they failed their
health checks locally and nothing here uses them. Inspect data with
`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres`; read sign-in emails at
http://127.0.0.1:54324.

Env lives in `.env.local` (gitignored):
`NEXT_PUBLIC_SUPABASE_URL` (browser → `127.0.0.1:54321`),
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_INTERNAL_URL`
(server inside Docker → `host.docker.internal:54321`). The two URLs differ because the browser and
the app container reach Supabase over different hosts.

### Docker (dev)

```bash
docker compose up --build      # build + run dev server on http://localhost:3000
docker compose up              # subsequent runs (source is live-mounted)
docker compose down            # stop
```

`docker-compose.yml` live-mounts the repo into the container and keeps `node_modules` in an
anonymous volume, so source edits hot-reload. When `package.json` changes, rebuild **and** renew
the volume — otherwise the container keeps the old `node_modules` and new packages are "module not
found":

```bash
docker compose up --build -d --renew-anon-volumes
```

## Architecture

The app is intentionally split so logic is testable without React:

```
app/page.tsx              → renders <TrackerApp/>
components/
  TrackerApp.tsx          → state, localStorage persistence, header actions, tab routing
  WeekTab.tsx             → home: swipeable week calendar, editor for the selected day (live or
                            archived), summary of the visible week, archive action
  Dropdown.tsx            → custom select that opens under its button (portalled to <body>)
  NumberInput.tsx         → the only number box: text input filtered by sanitizeNumber
  GoalCard.tsx            → target weight, progress bar, measured rate, projected date
  WorkoutTab.tsx          → start/resume, routines, workout history (only with a workoutStore, i.e. signed in)
  RoutineEditor.tsx       → routine draft (name, notes, exercises, sets, rest); Save writes it atomically
  ExercisePicker.tsx      → multi-select / create exercises; portalled to <body>
  SetMenu.tsx             → set type (working/warm-up/drop/failure) + remove, from the set number
  ExerciseNote.tsx        → per-exercise note, shared by the workout and the routine editor
  ActiveWorkout.tsx       → logging screen: clock, set table (previous/kg/reps/✓), rest timer bar,
                            header chip (WorkoutChip) shown on other tabs while a workout runs;
                            "Last time" box per exercise with an overload target (bestSet/overloadTargets)
  WorkoutCalendar.tsx     → swipeable week strip of trained days (dots). Deliberately the same card,
                            header and cell metrics as the Nutrition calendar, and first on the page,
                            so switching tabs doesn't move it — keep the two in step.
  WorkoutHistory.tsx      → compact workout rows by week (WorkoutList is reused by the day panel)
  ExerciseThumb.tsx       → exercise picture (or initial); zoomable viewer with start/end frames
  TrainingProgress.tsx    → Progress → Training: totals, weekly volume, muscle groups (sets, ×/week,
                            last trained, untrained groups), per-exercise e1RM / top weight / volume
  ProgressTab.tsx         → Body | Training switch (Training only when signed in); Body = goal, 4 key numbers (last 4 weeks), weight chart, History list of
                            archived weeks by month (a week opens in the calendar via focusDate)
  ui.tsx                  → KpiCard, Btn, Toast, EmptyState, BackupNotice
  LoginForm.tsx           → email one-time-code sign-in
  SettingsPanel.tsx       → slide-over opened from the avatar: account, preferences, data, sign out
lib/
  types.ts               → all shared types
  storage.ts             → TrackerStore interface + localStore (the persistence boundary)
  i18n.ts                → en/de/es/tr dictionaries (English is the source of truth)
  i18n-context.tsx       → I18nProvider + useT()
  theme.ts               → light/dark/system application
  offline-store.ts       → wraps a store with a local cache + retry, so the app works offline
  sync.ts                → pure snapshot ⇄ database-row mapping
  supabase-store.ts      → TrackerStore backed by Postgres (per-user rows)
  workout-store.ts       → WorkoutStore: exercises + routines, one call per change (no offline yet)
  workout-sync.ts        → pure workout row ⇄ type mapping
  use-workout-library.ts → loads workout data when the tab first opens; confirmed (not optimistic) writes;
                           falls back to a device copy when offline
  use-workout-session.ts → the workout being logged, kept in localStorage until Finish uploads it
  use-finished-workouts.ts → all finished workouts (history, its calendar, Training stats);
                           refetched when those screens open, finished/deleted ones applied in place
  exercise-catalog.ts    → free-exercise-db catalogue: picture URLs, lazy JSON load, popular ids
  exercise-catalog.json  → generated by `node scripts/build-exercise-catalog.mjs` (pinned commit)
  supabase/              → browser + server clients
  constants.ts           → STORAGE_KEY, day/field/color constants, KCAL_PER_KG
  calc.ts                → ALL pure logic (summaries, archiving, migration, chart data)
  health-import.ts       → pure: Health Auto Export JSON (or our `{ days }` shape) → one record per day
  health-store.ts        → Settings → Apple Health: resting kcal + sync keys (Postgres, RLS)
app/api/health/ingest/   → POST endpoint the iPhone posts to with a sync key (no session)
components/HealthSync.tsx → the Apple Health group in Settings
```

**Rule of thumb:** business logic goes in `lib/calc.ts` (pure, no React). Components stay
presentational and pass callbacks down. Put new shared types in `lib/types.ts`.

## Data model

- A **week** is `DayRow[]` (one row per day, ordered by `weekStartDay`). Numeric fields are stored
  as **strings** (raw input); `toNum()` parses them, returning `null` for blanks.
- Archiving snapshots the week into an `ArchivedWeek` (with `days` + pre-computed averages) and
  pushes it into `history`. `history` is **always kept sorted** by `weekStart`.
- There is no separate archive screen: the Week calendar pages back through archived weeks
  (`buildCalendarWeeks`) and edits them there. Progress → History lists archived weeks grouped by
  the month they start in (`groupWeeksByStartMonth`); tapping one opens the calendar on it.
  `archiveViewMode` is still stored for compatibility but no longer shown.
- Archived days are editable in place (`updateArchivedDay`), which recomputes that week's averages
  but keeps its `id`, `archivedAt`, `weekStart`/`weekEnd`. Date and day name are not editable.
- The calendar dot shows **how much** of a day is logged (`dayFill`): solid = every daily number
  is in, a ring = started but something's blank, nothing = untouched. A weigh-in never counts
  towards "complete" (it's optional by design), but a weigh-in alone still counts as started, and
  the day editor names what's missing (`missingFields`).
- A **goal** is `{ targetWeight, weeklyRate }` (raw strings, blank = not set). `goalProgress`
  reports where the cut stands; the measured rate comes from `weightSlopePerWeek`, a least-squares
  fit over the last 28 days of weigh-ins, and "now" is the 7-day moving average.
- `estimateTdee` derives maintenance calories from average intake plus what the scale actually did
  (`avgEat - kgPerWeek / 7 * KCAL_PER_KG`) — more trustworthy than a watch's burn figure.
- Persistence: the whole state (`{ goal, lastBackupAt, weekStartDay, archiveViewMode, week,
  history }`) is written to `localStorage` under `STORAGE_KEY` (`cut-tracker-v5`), debounced
  ~400ms. **Keep the key** — bumping it orphans real data. New fields must be optional and
  back-filled in `parseStoredData`.

## Auth & data (multi-user)

- Sign-in is **email one-time code / magic link** — no passwords stored. Sessions live in httpOnly
  cookies via `@supabase/ssr`; never put a token in `localStorage`.
- `middleware.ts` redirects signed-out visitors to `/login`, but **RLS is the real protection**:
  every table has `user_id = auth.uid()` policies, so a query missing a `where` cannot leak data.
- Schema (`supabase/migrations/`): `entries` is one row per user per day (a NULL column = not
  tracked, never 0), `archived_weeks` holds week boundaries only, `profiles` holds goal + settings.
  Averages are **always recomputed** by `lib/calc.ts` — never read back from storage.
- Workouts: `exercises`, `routines` → `routine_exercises` (the plan) and `workouts` →
  `workout_exercises` → `workout_sets` (one row per set; blank weight/reps = NULL). Child tables
  use composite `(id, user_id)` foreign keys, because RLS doesn't check the row a foreign key
  points at. At most one unfinished workout per user; exercises are archived, not deleted, once
  used; a workout keeps its own `name` when its routine is renamed or deleted.
  Routines are saved through the `save_routine` function, which replaces the
  routine's exercise list in one transaction (so `routine_exercises` ids change on every save).
- **Backdating**: picking a past day in the week strip logs a workout for it — the session is
  `backdated`, so there's no live clock (a duration is chosen instead), no rest timer, and
  "Previous" comes from before that date (`last_performance(ids, before)`).
- **Logging** happens on the device: the running workout (and its rest timer, as an end time) is
  written to `localStorage` (`cut-tracker-workout:<user>:session`) on every change, so a gym with no
  signal loses nothing. It is also **mirrored** to the DB ~2.5 s after the last change
  (`workoutToSync`, `finished_at` NULL) so another device can carry on with it: a device with no
  session of its own adopts the unfinished workout on load, and `syncState`
  (local/saving/synced/offline/elsewhere) is shown above the clock. `save_workout` refuses to
  un-finish a workout another device already finished, and the one-unfinished-workout index turns a
  second device's mirror into a 23505 → 'elsewhere' (it keeps logging locally). Discarding deletes
  the mirrored row, and ids dropped here are never adopted back. Finish goes through the same
  `save_workout` — idempotent by client id, so a retry never duplicates.
  A finished-but-unsent workout keeps `finishedAt` and retries on `online`. Only ticked sets are
  saved. Ticking a blank set copies the "Previous" value that was shown (`toggleSetDone`); a typed
  value is never overwritten. "Previous" comes from `last_performance`.
- **Exercise pictures** come from free-exercise-db (Unlicense) via jsDelivr, pinned to one commit in
  both `scripts/build-exercise-catalog.mjs` and `lib/exercise-catalog.ts` — keep the two in step.
  `exercises.catalog_id` links an exercise to its entry; `resolveCatalogId` falls back to an exact
  name match. The picker searches the whole catalogue; picking an entry creates the exercise.
- Local migrations aren't tracked in `supabase_migrations` (they were applied by hand), so
  `supabase migration up` re-runs `init` and fails. Apply a new file with
  `docker exec -i supabase_db_cut-tracker psql -U postgres -v ON_ERROR_STOP=1 -1 < <file>`.
- The `service_role` key must never appear in client code or the repo.
- **Offline**: `createOfflineStore` writes every save to a per-user `localStorage` cache first,
  then to Postgres; a failed write is retried on the browser's `online` event, and queued edits
  coalesce to the latest snapshot. `load` throws when the server is unreachable **and** there's no
  cache, so the app blocks saving instead of overwriting real rows with an empty snapshot.
  Signing out clears the cache.
- **Writes are per day.** `createSupabaseStore` keeps a baseline of what the server holds and
  `diffRows` reduces a save to the days that actually changed — an unchanged save writes nothing,
  editing one day writes one row, and a reconnecting device leaves days it never touched alone.
  With no baseline (offline start) it re-reads first, and **withholds deletes**: this copy can't
  tell "deleted here" from "added on another device", and losing a day is worse than keeping a
  stale one.

## Apple Health import

- Apple Health has no cloud API, so an app on the phone posts to `POST /api/health/ingest` with
  `Authorization: Bearer ft_…` (a **sync key** from Settings → Apple Health; only its SHA-256 is
  stored, in `api_tokens`). Health Auto Export today; a native iOS app later can post the simple
  `{ days: [...] }` shape to the same endpoint. `middleware.ts` must keep excluding `api/health/`.
- The route parses (`lib/health-import.ts`) and calls `ingest_health(token, days)` with the anon
  key — SECURITY DEFINER, it resolves the user from the key. Raw numbers go to `health_days`;
  `entries` gets **burn = `profiles.resting_kcal` + Active Energy** (left alone when resting kcal
  isn't set — the watch only logs resting energy while worn, so its own figure undercounts),
  eat/protein/carb/fat from Dietary Energy and nutrients, weight from Body Mass.
- **A typed value always wins.** `entries.auto_fields` lists the columns an import set; an import
  only writes a column that's blank or already in that list, and `patch_entries` (every app save)
  removes the columns it writes from it. Only days within the last 120 are imported.
- **App writes are per field.** `diffRows` produces `EntryPatch`es (only changed columns; a day
  this copy never saw sends only what was typed; a cleared day sends nulls for the columns it
  knew) and `patch_entries` applies them, dropping a row left empty. The store's baseline is the
  server rows *for the days on screen* (`withinDates(rows, shownDates(snapshot))`), so a day
  imported ahead of the live week is never diffed against or deleted.
- `TrackerApp` re-reads when the app returns to the foreground (and after archiving), but only
  when `store.isIdle()` and no save is queued — a re-read must never roll back an unsaved edit.

## UI conventions

- **Plurals:** pass `count` and add a `<key>.one` entry — `t('log.setCount', { count: 1 })` → "1 set".
- **Every user-facing string goes through `useT()`** — never inline English in a component.
  Add the key to `en` in `lib/i18n.ts` first; TypeScript then forces `de`, `es` and `tr` to define it.
- **Colours always come in pairs**: a light value plus a `dark:` variant. Chart colours read CSS
  variables (`--chart-grid`, `--tooltip-bg`, …) defined in `globals.css`, so Recharts follows too.
- **Cards and floating chrome use the shared classes** in `globals.css` — `surface` (cards),
  `chrome` (header), `sheet` (slide-over), `popover`, `track`/`thumb` (segmented controls),
  `field` (inputs). Don't hand-roll `bg-white dark:bg-zinc-900` on a new card: glass mode
  (`html.glass`, a device-local preview toggled in Settings) restyles these classes only.
- The page colour belongs on `<html>` (it shows when you scroll past either end), and `dark:`
  utilities can't target `<html>` itself — set it with `html.dark { … }` in `globals.css`.
  Overscroll bounce is disabled (`overscroll-behavior-y: none`) so no flat band shows past the
  ends; the header (`.chrome`) is clear at the top and frosts via `data-scrolled` once you scroll.
- **Nothing in the header may move on its own.** It's a three-column grid so the tabs stay centred
  whatever appears beside them, the sync badge waits ~800ms before saying "Saving…" (a quick save
  used to make it blink on every keystroke and every settings change), and the tab highlight only
  glides when the tab changes — a resize or a different language snaps it.
- Header + main sit inside `.app-page`, which scales/blurs back (`.is-behind`) while the settings
  panel is open. Anything `position: fixed` (the colour wash, the panel, toasts, dropdown lists)
  must stay **outside** it — a transformed ancestor re-anchors fixed positioning.
- Motion uses the `ease-sheet` curve and the `animate-*` keyframes in `tailwind.config.ts`;
  `prefers-reduced-motion` switches it all off. Don't animate the background wash — every frosted
  surface would have to re-blur on each frame.
- The signed-in page is server-rendered, where `window`/`localStorage` don't exist. `TrackerApp`
  therefore renders `<AppSkeleton/>` until the user's data has loaded, and only then the screens —
  so code inside the screens runs client-only and can read the clock directly (`WeekTab` starts on
  today). Don't render real content before load: the defaults (first weekday, English, 'system'
  theme) would flash. Likewise `applyTheme` waits for load; the inline script in the layout has
  already applied the stored theme.

## Invariants — do not break these

1. **Never coerce a blank cell to `0`.** Blank = "not tracked" and must be excluded from averages
   (`toNum('') === null`). Coercing to `0` silently corrupts every average and was a real past bug.
   The live week and the archived snapshot must produce the *same* numbers for the same data.
2. **`weekSummary` / averages skip nulls**; `movingAverage` skips gaps too (never treats them as 0).
3. **Migration is mandatory for stored/imported data.** All inbound data goes through
   `parseStoredData` → `migrateWeek`, which validates shape and back-fills legacy fields
   (e.g. old `sundayWeight` → `avgWeight`). Don't read raw JSON straight into state.
4. **`deficit = burn - eat`.** Positive deficit = losing. Expected fat loss = `deficit / KCAL_PER_KG`
   (7700 kcal/kg). Colour direction: lower weight/eat is "good" (green) on a cut.
5. Weight can be logged on **any day** (daily weigh-ins); trends use a 7-day moving average.
6. **Never write a value the user didn't log.** Archiving used to copy last week's weight into the
   new week, inventing a weigh-in. Derived stats stay `null` until there's enough real data
   (`estimateTdee` needs 10+ intake days, `weightSlopePerWeek` 3 weigh-ins spanning a week).
7. Progress reads `collectDailyRowsWithLive(history, week)` so the **current week counts too**;
   an archived day wins over a live row for the same date.
8. The home calendar is `buildCalendarWeeks(history, week)`: calendar-aligned 7-day pages ending
   with the live week. Each `CalendarDay` carries a `source` (live index, or archived week id +
   index) so edits are written back to where the day lives; `source: null` = never tracked
   (read-only). Older archives can start on a different weekday — never page by archive.
9. **Warm-ups don't count.** `isWorkingSet` (ticked and not a warm-up) is what totals, volume,
   records, "Previous" and `last_performance` use; `setLabels` numbers working sets and letters the
   rest (W/D/F). A warm-up row is skipped when lining a set up with its previous value.
10. **Numbers are validated at every boundary**, all driven by `FIELD_RULES`/`GOAL_RULES` in
   `constants.ts` (which mirror the DB check constraints):
   - typing → `<NumberInput>` runs `sanitizeNumber` (digits + one decimal point; comma, Persian
     and full-width digits accepted). Never use `type="number"` — browsers disagree about it.
   - import/stored data → `cleanStoredNumber` accepts only values that already are plain numbers
     and blanks the rest (never "cleans" `-5` into `5`); day names and dates are validated too.
   - writes → `dayRowToEntry` holds back out-of-range values (e.g. weight "7" mid-typing), since
     the DB would refuse them and stall the sync.

## Installed on a phone

- `app/manifest.ts`, `public/sw.js`, `components/ServiceWorker.tsx` and `public/icons/*` (built by
  `scripts/build-icons.mjs`) make the app installable from Safari. The worker registers **only in
  production**, and `middleware.ts` must keep excluding the manifest, `sw.js`, `/icons` and
  `/offline` — redirecting those to `/login` makes the app un-installable.
- The worker never touches Supabase: the app has its own offline handling. It keeps the app's own
  files, the page you're on (the page posts `{type:'prime'}` after every route change, because
  signing in doesn't reload) and the exercise pictures (opaque responses, so `response.ok` is
  false — check `response.type === 'opaque'` too). Cache lookups pass `ignoreVary: true`, since
  Next varies its HTML on router headers.
- **Every read has a deadline** (`lib/with-timeout.ts`): offline, the Supabase client can hang
  instead of failing, which used to leave the app on its loading placeholder for good. Writes are
  deliberately not wrapped — they're queued and retried.
- `viewportFit: 'cover'` plus the safe-area padding in `globals.css` keeps the header, the rest
  timer and toasts clear of the notch and the home indicator.

## Gotchas

- Dates are `YYYY-MM-DD` strings. Always anchor parsing at noon (`new Date(\`${d}T12:00:00\`)`)
  and format with `toISODate()` (local, not `toISOString()`) to avoid timezone day-shifts.
- Don't run `npm run build` locally while the Docker dev container is up — both write the
  shared `.next/` and the dev server starts returning 404. Use `npx tsc --noEmit` instead, or
  fix with `docker compose stop && rm -rf .next && docker compose start`.
- `'use client'` is required at the top of `TrackerApp.tsx` (uses hooks + `localStorage`).
- A scroll-snap pager (both week strips) is positioned in **pixels**: any reflow — a rotated phone,
  a resized window, a mobile toolbar sliding away — can leave it on another week, so both re-anchor
  the current page on `resize` / `visualViewport` resize.
- Anything derived from "now" (today's row, the backup age) must be resolved **after mount**
  (see `useEffect(() => setToday(todayISO()))` in `WeekTab`) — the server and the browser can sit
  in different timezones, which would otherwise be a hydration mismatch.
- There are no tests yet. If you add logic to `lib/calc.ts`, it's pure and easy to unit-test.
- **Keep the repo out of iCloud-synced folders** (Desktop/Documents). It used to live on the
  Desktop, where `tsc` took 5 minutes of mostly waiting on file downloads and webpack logged
  "Unknown system error -35". It now lives in `~/Projects/cut-tracker`.
