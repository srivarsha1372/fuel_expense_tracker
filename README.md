# FuelLog

Motorcycle fuel and expense tracker. It is a mobile-first PWA, designed primarily for iPhone Safari.
Locale is India: amounts in ₹ INR, distances in km, fuel in litres.

## Status

| Phase | Scope | State |
| ----- | ----- | ----- |
| 1 | Frontend, navigation, dashboard, fuel, expenses, analytics, garage | Done |
| 2 | Supabase auth, migrations, RLS, database services, motorcycle CRUD | Done |
| 3 | Fuel tracking engine: full/partial refills, odometer validation, edit & delete with mileage impact | Done |
| 4 | Offline: app-shell caching, IndexedDB queue, sync status | Planned |

## Scripts

| Command               | What it does                                                    |
| --------------------- | --------------------------------------------------------------- |
| `npm run dev`         | Dev server at http://localhost:5173                             |
| `npm run typecheck`   | TypeScript strict check                                         |
| `npm test`            | All local tests: unit tests plus database RLS tests (no Docker, no network) |
| `npm run test:db`     | Database schema and RLS isolation tests only                    |
| `npm run test:remote` | Live isolation test against a real Supabase project. Needs `.env.test.local` (see [Remote tests](#remote-tests)) |
| `npm run build`       | Type check, then production build into `dist/`                  |

## Supabase setup

1. Create a Supabase project. A free tier is fine; for development, a separate staging project is better.
2. **Apply the migrations.** Either:
   - run `npx supabase login`, then `npx supabase link --project-ref <ref>`, then `npx supabase db push`; or
   - paste each file from `supabase/migrations/` into Dashboard → SQL Editor, in order.
3. **Configure auth.** Go to Dashboard → Authentication → URL Configuration:
   - Set **Site URL** to your deployed URL (for example `https://fuellog.vercel.app`).
   - Add `https://<your-domain>/reset-password` and `http://localhost:5173/reset-password` to **Redirect URLs**.
4. **Set environment variables.** Copy `.env.example` to `.env.local` and fill in:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` (or the legacy `VITE_SUPABASE_ANON_KEY`)

   On Vercel, add the same variables under Project → Settings → Environment Variables.
5. Restart `npm run dev`.

> **Never put the secret / `service_role` key in a `VITE_` variable.** Anything prefixed `VITE_` is shipped to the
> browser. The app checks the configured key at startup and refuses to run with a secret or service-role key.

### Backend modes

| Situation                        | Behaviour                                                                    |
| -------------------------------- | ---------------------------------------------------------------------------- |
| Supabase env vars set            | Real accounts and data                                                        |
| `npm run dev` without env vars   | **Demo mode:** in-memory sample data, no sign-in, clearly labelled in Garage |
| Production build without env vars | Shows a "FuelLog isn't configured" screen. Demo data is not in the bundle.  |

## Security model

All of this is enforced in the database (`supabase/migrations/`), not just in the UI:

- **User ownership.** Every user-owned table has `user_id uuid not null default auth.uid()`. The client never sends
  `user_id`.
- **RLS.** RLS is enabled on every table, with separate select/insert/update/delete policies for `authenticated`,
  each requiring `user_id = auth.uid()`. The `anon` role has no table privileges at all.
- **Related-record ownership.** Child tables use a composite foreign key: `(motorcycle_id, user_id)` references
  `motorcycles(id, user_id)`. A fill-up, expense or reminder can only point at a motorcycle owned by the same user,
  even if a policy were later loosened.
- **Business rules in the database:**
  - `total_amount` is a generated column: `round(quantity_litres * price_per_litre, 2)`.
  - Odometer readings are unique per motorcycle, and a trigger rejects readings that go backwards relative to fill-up
    dates, or that are below the motorcycle's initial odometer.
  - A motorcycle's initial odometer can't be raised above one of its fill-ups.
  - Deleting a fill-up flagged "missed a fill-up before this" moves the flag to the next fill-up, so mileage is
    never computed across unlogged fuel.
  - Each user has at most one primary motorcycle.
  - Registration numbers are unique per user, ignoring spacing and case.
- **Numbers.** Money and measurements use `numeric`; primary keys are UUIDs.
- **Idempotent saves.** Forms generate the record id once. A retried save after a network error returns the existing
  row instead of creating a duplicate.
- **No data shared between accounts.** The query cache is cleared whenever the signed-in user changes.

### How isolation is tested

`supabase/tests/rls.test.ts` runs the real migrations on [PGlite](https://pglite.dev), which is Postgres compiled to
WASM, inside Vitest. A small shim recreates Supabase's `auth.uid()` and its `anon` / `authenticated` /
`service_role` roles and default grants. Each test switches role and JWT claims the same way PostgREST does, then
checks that:

- RLS is on for every table, money and measurement columns are `numeric`, and `anon` is denied;
- user B cannot read, update or delete user A's rows;
- user B cannot attach fill-ups or expenses to A's motorcycle, impersonate A, or hand rows over to another user;
- generated totals, duplicate odometer readings, odometer order, the single-primary rule and registration uniqueness
  are all enforced;
- the Phase 3 rules hold: initial-odometer limits, in-place edits (which recompute `total_amount`), same-day fill-ups,
  the missed-fill flag moving forward on delete, and cascading motorcycle deletes.

The suite has been mutation-checked. Weakening the select policy, or replacing the composite foreign key with a plain
one, makes it fail, and so does disabling any of the Phase 3 triggers.

`supabase/tests/remote-isolation.test.ts` repeats the key checks against a live project through the public API. It
is not part of `npm test`; see [Remote tests](#remote-tests).

### Remote tests

`npm run test:remote` signs in as two test users through the public API, with the publishable key, like the app.
It then checks that user B can't read, change, delete or attach to user A's data, and that anonymous clients get
nothing. It creates one motorcycle and one fill-up under user A, tagged `RLS…`, and deletes them at the end.

**One-time setup**

1. **Use a staging project if you can.** The test only touches rows it creates, but it does write to the database.
   Apply the migrations to that project (`npx supabase db push --remote`).
2. **Create two dedicated test accounts.** In Dashboard → Authentication → Users → **Add user**, create two users
   and tick **Auto Confirm User**. Use addresses that belong to no real person and are never used to sign in to the
   app, for example `fuellog-test-a@yourdomain` and `fuellog-test-b@yourdomain`.
3. **Create `.env.test.local`** in the project root and copy the six commented lines from the "Remote tests" section
   of `.env.example` into it, without the `#`:

   | Variable | Value |
   | -------- | ----- |
   | `SUPABASE_URL` | Dashboard → Project Settings → API (`https://<ref>.supabase.co`) |
   | `SUPABASE_PUBLISHABLE_KEY` | The **publishable** key (`sb_publishable_…`) |
   | `TEST_USER_A_EMAIL` / `TEST_USER_A_PASSWORD` | Test account A |
   | `TEST_USER_B_EMAIL` / `TEST_USER_B_PASSWORD` | Test account B (a different account) |

   `.env.test.local` is git-ignored. Never commit it, and never put these values in `.env.local`.

**Run**

```bash
npm run test:remote
```

**How the credentials are kept safe**

- **Only this command reads the file.** `test:remote` runs Vitest in a dedicated `remote-test` mode. In that mode
  only, `vite.config.ts` uses Vite's `loadEnv` to read `.env.test.local`, keeps just the six variables above, and
  passes them to the test process.
- **Never in the app.** `npm run dev`, `npm run build` and `npm test` never read `.env.test.local`. The variables
  have no `VITE_` prefix, so Vite can't expose them through `import.meta.env` or put them in the bundle.
- **Only a publishable key is accepted.** The test refuses secret (`sb_secret_…`) keys and legacy JWT keys, which
  includes `service_role` and the legacy anon key, so it can never bypass RLS.
- **Credentials don't reach the logs.** Error messages name the variable (for example
  `Missing remote test variables: TEST_USER_B_PASSWORD`) but never print its value. A failed sign-in names the
  account as `TEST_USER_A` or `TEST_USER_B`, not by email.
- **Bad configuration fails loudly.** Missing values, values still at the `.env.example` placeholders, an `http`
  URL, or the same account for A and B all stop the run with an error. The tests are never skipped.
- **Shell variables win.** A variable already set in your shell takes precedence over the file, so CI can supply
  the values as secrets instead.

## Architecture

```
src/
  app/              router, providers (theme, auth, active motorcycle), config-error screen
  components/
    ui/             reusable primitives (Button, Card, Field, Switch, ToggleRow, ConfirmDialog, Toast…)
    layout/         AppShell (bottom tabs / sidebar, onboarding gate), headers, bike switcher
    charts/         shared Recharts pieces
  features/
    auth/           sign in / sign up / forgot password, reset-password, RequireAuth
    dashboard/      overview
    fuel/           history, add/edit/delete screen, schema, fuel engine (logic.ts)
    expenses/       list, entry, schema, categories
    analytics/      KPIs and charts (lazy-loaded)
    garage/         motorcycles (add / edit / delete / primary), maintenance, settings & account
  hooks/            useBikeData, useOnlineStatus
  lib/calculations/ pure business logic: money, mileage, cost per km, maintenance, aggregations
  services/
    repository.ts   data-access interface + error types
    auth.ts         auth service (Supabase, plus a dev-only demo auth)
    queries.ts      TanStack Query hooks
    supabase/       client, key guard, row mappers, DB error mapping, repository, DB types
    mock/           DEV-ONLY demo data (excluded from production builds)
supabase/
  migrations/       version-controlled schema
  tests/            PGlite RLS harness and tests; optional live test
```

UI never talks to Supabase directly. It goes through the `Repository` interface and its TanStack Query hooks, and
database errors are mapped to user-facing messages in `services/supabase/errors.ts`.
`src/services/supabase/database.types.ts` mirrors the schema by hand. Once the CLI is linked, regenerate it with
`npx supabase gen types typescript --linked`.

## Business rules

- **Fuel total:** `total_amount = quantity × price_per_litre`, rounded to paise. The database computes it, and
  recomputes it when a fill-up is edited. "Pay by amount" entry converts to litres (3 decimals) first.
- **Mileage (full tank to full tank):**
  - `distance` = the odometer at the current full tank minus the odometer at the previous full tank.
  - `fuel` = all fuel bought since the previous full tank, including the current fill.
  - A fill-up marked "missed a fill-up before this" breaks the chain.
  - Mileage is **confirmed** only when at least one full-to-full segment exists. The average is weighted by
    distance.
  - Otherwise the figure is labelled **Estimated**, or no figure is shown. The estimate treats each fill's fuel as used
    by the next fill, and skips stretches that follow a missed fill-up.
  - Partial fills only count when a full tank closes their stretch. Fuel bought before the first full tank, or
    inside a broken chain, is never used for mileage.
- **Odometer validation** (`features/fuel/logic.ts`, mirrored by the database):
  - The reading must be at or above the motorcycle's initial odometer.
  - One fill-up per reading. An identical date + reading + litres is reported as already logged.
  - An earlier date can't have a higher reading, and a later date can't have a lower one. Same-day fill-ups may be in
    any order. When editing, the entry is checked against every entry except itself.
  - Non-blocking warnings: more distance than one tank's range (capacity × 100 km/L) since the previous fill-up, or a
    tank whose mileage falls outside 8–100 km/L.
- **Edits and deletes:** mileage is always recomputed from the whole history. The edit screen previews how this
  fill-up counts (closes a tank, part of a tank, starts a new reading, waiting for the next full tank, or not
  measurable). It also shows how an edit or delete will change the average before you confirm.
- **Cost per km:** total spend in the period ÷ distance. Distance runs from the last reading before the period.

## iPhone-first details

- Safe-area padding, and 16 px inputs so Safari does not zoom in.
- Numeric fields open the decimal or number keypad.
- Primary actions are thumb-reachable: a floating add button and a sticky Save button.
- The motorcycle switcher is a native `<select>`.
- Light, dark and system themes are supported.
- Sign out is always reachable. On large screens it's at the top of the sidebar; on phones it's in Garage, and on the
  welcome screen shown before the first motorcycle is added.
- Every data view has loading, empty and error states.
- The offline banner currently says new entries can't be saved; Phase 3 adds offline queueing.

## Deployment

Deploy to Vercel. `vercel.json` rewrites all routes to `index.html`. Set the two `VITE_SUPABASE_*` variables in the
Vercel project before building.
