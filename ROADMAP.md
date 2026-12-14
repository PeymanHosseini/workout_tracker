# Roadmap

Where the app stands and what comes next. Rough order, not a contract — it changes whenever using
the thing in a gym says it should.

**How work happens here:** one branch per step, reviewed in the running app, committed only then.
Migrations are applied to the local database by hand (see [README.md](README.md)).

---

## Done

**Nutrition** — daily logging, the swipeable week calendar, archived weeks, goal with projected
date, TDEE from intake vs the scale, four languages, light/dark/glass, accounts, offline cache.

**Workout** — built in steps through September 2026:

| # | Step | Where it landed |
| --- | --- | --- |
| 1 | Progress tab (replacing Archive and Trends) | `411d890` |
| 2 | Workout tables: exercises, routines, workouts, sets | `04e239b` |
| 3 | Routines and the exercise picker | `d9a8915` |
| 4 | Logging a workout: clock, sets, rest timer | `6264e28` |
| 5 | Workout history, "last time" and overload targets | `afeba0e` |
| 7* | Training progress, exercise pictures, Nutrition rename | `5b68a20` |
| — | Week strip, day panel, logging a forgotten session | `3cae579` |
| 6 | Mirror the workout in progress → resume on another device | `b50dc25` |
| 8 | Warm-up/drop/failure sets, per-exercise notes, reorder | `bd60398` |
| 10a | Installable on a phone: icons, manifest, offline shell | `15e61af` |
| 10b | Deployed on Vercel + hosted Supabase | 22 Sep 2026 |
| 13 | Apple Health import; per-field day writes | branch `apple-health-sync` |

\* Step 7 (per-exercise progress) mostly arrived early with the Training charts; only the
personal-records list is still open.

---

## Next

### 9. Gym ergonomics

- **Supersets** — group exercises so the rest timer treats them as one round.
- **Plate calculator** — "100 kg" → what to hang on the bar, per side.
- **Personal records** — the list step 7 didn't finish: best weight, best estimated 1RM, best
  volume per exercise, and a nudge when one falls.
- **Drag to reorder** instead of the up/down arrows.

### ~~10. Put it online~~ — done, 22 Sep 2026

Live at <https://workout-tracker-mu-lac.vercel.app>: Vercel serves the app, Supabase project
`uhxbkjvogxxwdbtapmds` holds the data, and the schema was pushed with `supabase db push`. Still
open before anyone else joins: **its own SMTP sender** (the built-in one is rate-limited to a few
emails an hour) and the items in §12.

### 11. Further on the iPhone

Installing from Safari works as soon as it's deployed (DEPLOY.md, §3). Beyond that:

1. **Capacitor wrapper** — the same app inside a real iOS shell, TestFlight for friends, the App
   Store when it's worth it. Needs the Apple Developer Program ($99/year) and an app that doesn't
   read as "just a website": offline, notifications, home-screen polish.
2. **Native (React Native / Expo)** — only for what a web view can't do: background rest timers,
   Apple Watch, Health. `lib/` is pure TypeScript with no React or browser code precisely so the
   maths and sync could move across; the screens would be rebuilt.

### 12. Before anyone else signs up

- Rate limiting on sign-in, a privacy policy, and account deletion (Apple requires the last one).
- Automated tests around `lib/calc.ts` — it's pure and easy to test, and nothing enforces it today.
- Database backups on the hosted project.

---

## Ideas, unscheduled

- **Hevy CSV import** — match exercise names to the catalogue, ask about the ones that don't, skip
  workouts already logged. Shelved on 18 Sep 2026: not wanted for now, and Hevy is still running
  alongside as a second opinion.
- **Body measurements** (waist, chest) alongside weight.
- **A weekly review**: what the training and the deficit did to each other.
- **Programmes** — routines in a planned week, not just a list.
- **Google Fit / Health Connect** import, through the same endpoint as Apple Health.
- **Mark imported numbers** in the day editor (`entries.auto_fields` already says which they are).
- **Self-hosted exercise pictures** if the CDN ever becomes a liability.
- **A real name**, replacing the *Fitness Tracker* placeholder — then the icon, the sign-in email
  and the manifest follow it. The repo and storage keys stay `cut-tracker`.

---

## Notes on scale

The data is small: a workout is a few dozen rows, a year of training well under a megabyte per
person. Nothing here needs rearchitecting for a few thousand users.

| Users | What it runs on | Roughly |
| --- | --- | --- |
| You and friends | Supabase free + Vercel free | $0 |
| ~1–2k | Supabase Pro + Vercel Pro | ~$45/month |
| App Store as well | Apple Developer Program | +$99/year |

What would actually need attention at that size: backups, sign-in rate limits, the pictures CDN,
and the legal pages above — not the database.
