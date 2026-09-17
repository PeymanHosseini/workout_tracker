# Cut Tracker

A single-user calorie-deficit / cut tracker. Next.js 14 (App Router) + TypeScript (strict) + Tailwind + Recharts. All data lives in the browser's `localStorage` — there is no backend, no auth, no database.

## Commands

```bash
npm run dev      # dev server on http://localhost:3000
npm run build    # production build (also runs tsc + type checks)
npm start        # serve the production build
npm run lint     # next lint (ESLint not yet configured — will prompt)
npx tsc --noEmit # typecheck only
```

### Docker (dev)

```bash
docker compose up --build      # build + run dev server on http://localhost:3000
docker compose up              # subsequent runs (source is live-mounted)
docker compose down            # stop
```

`docker-compose.yml` live-mounts the repo into the container and keeps `node_modules` in an
anonymous volume, so source edits hot-reload. Rebuild (`--build`) only when `package.json` changes.

## Architecture

The app is intentionally split so logic is testable without React:

```
app/page.tsx              → renders <TrackerApp/>
components/
  TrackerApp.tsx          → state, localStorage persistence, header actions, tab routing
  WeekTab.tsx             → today-first entry (today card + collapsed days, optional table view)
  GoalCard.tsx            → target weight, progress bar, measured rate, projected date
  ArchiveTab.tsx          → archived weeks/months list, editable days, compare table
  TrendsTab.tsx           → trend KPIs (incl. estimated TDEE, streak) + charts
  ui.tsx                  → KpiCard, Btn, Toast, EmptyState, BackupNotice
lib/
  types.ts               → all shared types
  constants.ts           → STORAGE_KEY, day/field/color constants, KCAL_PER_KG
  calc.ts                → ALL pure logic (summaries, archiving, migration, chart data)
```

**Rule of thumb:** business logic goes in `lib/calc.ts` (pure, no React). Components stay
presentational and pass callbacks down. Put new shared types in `lib/types.ts`.

## Data model

- A **week** is `DayRow[]` (one row per day, ordered by `weekStartDay`). Numeric fields are stored
  as **strings** (raw input); `toNum()` parses them, returning `null` for blanks.
- Archiving snapshots the week into an `ArchivedWeek` (with `days` + pre-computed averages) and
  pushes it into `history`. `history` is **always kept sorted** by `weekStart`.
- The archive can be viewed **weekly** (one entry per archived week) or **monthly**
  (`buildMonthlyPeriods` re-buckets days by calendar month). Both produce a `DisplayPeriod`.
  In monthly view each month lists its archived weeks (`groupWeeksByMonth`; a week spanning two
  months appears under both).
- Archived days are editable in place (`updateArchivedDay`), which recomputes that week's averages
  but keeps its `id`, `archivedAt`, `weekStart`/`weekEnd`. Date and day name are not editable.
- A **goal** is `{ targetWeight, weeklyRate }` (raw strings, blank = not set). `goalProgress`
  reports where the cut stands; the measured rate comes from `weightSlopePerWeek`, a least-squares
  fit over the last 28 days of weigh-ins, and "now" is the 7-day moving average.
- `estimateTdee` derives maintenance calories from average intake plus what the scale actually did
  (`avgEat - kgPerWeek / 7 * KCAL_PER_KG`) — more trustworthy than a watch's burn figure.
- Persistence: the whole state (`{ goal, lastBackupAt, weekStartDay, archiveViewMode, week,
  history }`) is written to `localStorage` under `STORAGE_KEY` (`cut-tracker-v5`), debounced
  ~400ms. **Keep the key** — bumping it orphans real data. New fields must be optional and
  back-filled in `parseStoredData`.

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
7. Trends read `collectDailyRowsWithLive(history, week)` so the **current week counts too**;
   an archived day wins over a live row for the same date.

## Gotchas

- Dates are `YYYY-MM-DD` strings. Always anchor parsing at noon (`new Date(\`${d}T12:00:00\`)`)
  and format with `toISODate()` (local, not `toISOString()`) to avoid timezone day-shifts.
- Don't run `npm run build` locally while the Docker dev container is up — both write the
  shared `.next/` and the dev server starts returning 404. Use `npx tsc --noEmit` instead, or
  fix with `docker compose stop && rm -rf .next && docker compose start`.
- `'use client'` is required at the top of `TrackerApp.tsx` (uses hooks + `localStorage`).
- Anything derived from "now" (today's row, the backup age) must be resolved **after mount**
  (see `useEffect(() => setToday(todayISO()))` in `WeekTab`) — the server and the browser can sit
  in different timezones, which would otherwise be a hydration mismatch.
- There are no tests yet. If you add logic to `lib/calc.ts`, it's pure and easy to unit-test.
