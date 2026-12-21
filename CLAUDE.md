@AGENTS.md

# LibriDen — a multi-account reading tracker

The owner's own library on it is "The Weeselry" (awards: "Weesels"); family and invited friends have their own accounts.

Next.js App Router + Turbopack + TypeScript + Tailwind v4 (CSS-first config, tokens in `app/globals.css`).
Direct `pg` Pool against Supabase Postgres — **no ORM**.

## Dev vs production databases

There are two Supabase projects (both Postgres 17, Singapore region):
- **dev** (`weeselry-dev`): what `.env.local` points at. Local work, scripts and checks run here by default. It started as a full copy of production's `public` schema and can be freely written to or reset.
- **production**: the real reading data. Its connection string lives only in `.env.prod.local` (git-ignored). Touch it only deliberately, when the user asks for something to happen on the live site, e.g. applying a migration that is shipping.

Vercel Production uses the production database. Preview deployments should use dev (configured per environment in Vercel).

## Working with the database

- Schema changes are plain SQL files in `supabase/migrations/NNNN_description.sql`, numbered sequentially. There is no migration CLI/runner — apply a new file by hand with a disposable script, **to dev first**, then to production (`.env.prod.local`) only when the change is about to ship:
  ```js
  // scripts/_apply-migration.mjs
  import { config } from "dotenv"; import fs from "node:fs"; import pg from "pg";
  config({ path: process.argv[3] ?? ".env.local" }); // pass .env.prod.local to target production
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await pool.query(fs.readFileSync(process.argv[2], "utf8"));
  ```
  then delete the script. Before altering a constraint, check its actual generated name first (`select conname from pg_constraint where conrelid = 'table'::regclass`) — don't assume Postgres's default naming.
- One-off DB checks/backfills: write to `scripts/_check-*.mjs` / `scripts/_verify-*.mjs`, run with `node`, delete immediately after use. Never leave throwaway scripts in the repo.
- Refreshing dev from production: Postgres client tools come from Homebrew `libpq` (`$(brew --prefix libpq)/bin`). `pg_dump --schema=public --no-owner --no-privileges -Fc` from production, then `pg_restore --no-owner --no-privileges` into dev (the "schema public already exists" error is expected). Use the session-mode port **5432** on the pooler host for both: pg_dump/pg_restore don't work reliably through transaction pooling (6543), which the app itself uses.
- Frozen/derived data (generated_stories, tier boards, etc.) that depends on since-fixed logic needs an explicit wipe-and-regenerate, not just a code fix — check for a `backfill:*` npm script first.

## Working with the dev server

No browser tool is available in this environment — verify UI work via `curl` against rendered HTML/JSON, not by looking at it.

```
ps aux | grep "next dev" | grep -v grep | awk '{print $2}' | xargs -r kill
nohup npm run dev > /tmp/next-dev.log 2>&1 & disown
sleep 6
COOKIE=$(npx tsx scripts/lib/appSession.ts test-a@weeselry.test)
curl -s -b "$COOKIE" http://localhost:3000/some-route
```

Every route, including API routes, is gated by `proxy.ts` on a Supabase Auth session — signed out, pages redirect to `/login` and API routes return 401 `{"error":"Not signed in"}`. `scripts/lib/appSession.ts` mints a real session cookie for any account using `SUPABASE_SECRET_KEY` (no password, no email sent); scripts that call the app's API take `--user=<email>` and use it the same way.

Accounts: sign-up is invite-only (open sign-up is switched off in Supabase; `app/api/auth/signup` creates users with the secret key after checking an invite code). Server code gets the signed-in user from `getCurrentUser()` / `requireAdmin()` in `lib/auth.ts` (verified via `getClaims()`, never `getSession()` alone). Dev has two test accounts, `test-a@weeselry.test` and `test-b@weeselry.test` (not admins), for checking one user's view against another's.

Always finish a piece of work with `npx tsc --noEmit` and `npx eslint <touched paths>` — both must be clean (pre-existing unrelated lint debt elsewhere in the repo is expected and not yours to fix incidentally).

## House conventions worth knowing before writing new UI

- Every personal table has `user_id` (see `docs/multi-user-plan.md` for which are shared). Every query on them takes the user from `requireUser()` (routes) / `requireUserId()` (pages) in `lib/auth.ts` and filters or stamps `user_id` — never from the request body. Upserts keyed on something other than `user_id` (e.g. `on conflict (book_id)`) must check ownership first and guard the update with `where <table>.user_id = excluded.user_id`. Rows pointing at a book have composite FKs `(book_id, user_id) -> books`, so cross-user links fail at the DB.
- Shared reference data with no `user_id`: authors, narrators, series, genres, prompts, rating_categories, rating_templates, weesel_categories (read-only defaults everyone uses). Lists built from them should still only show what the reader actually has.
- Years are per reader: use `getTrackingYears()` (`lib/trackingYears.ts`) — never hard-code a year list or start date.
- Library and awards names are per reader: `getNames()` / `getAwardsName()` (`lib/names.ts`) on the server, `useNames()` (`app/shared/NamesContext.tsx`) in client components. Never hard-code "The Weeselry" / "Weesels"; the site itself is `SITE_NAME` ("LibriDen").

- No charting library — line/area/bar charts are hand-rolled SVG (`viewBox`, `preserveAspectRatio="none"`, manual `M`/`L` path strings, `currentColor` + CSS variable tokens). See `app/stats/PaceHeroChart.tsx` for the canonical example.
- A Client Component's static function properties (e.g. `Widget.size = "x"`) do NOT survive being read from a Server Component — keep the widget itself a Server Component and push interactivity into a nested `"use client"` leaf.
- Drag-and-drop is hand-rolled Pointer Events (mouse + touch unified), not a library — track drag state in refs (not just React state) since pointermove/pointerup handlers are attached once per gesture and would otherwise close over stale values.
- `app_settings` is a flat key/value table (`app/api/app-settings/route.ts`) — reach for it before adding a new settings table.
- A read book normally has a `date_finished`; an imported "read, date unknown" one has `status = 'read'` and no date (`scripts/import-goodreads.ts`). It counts in all-time totals but towards no year -- use `isFinished()` (`app/shared/isFinished.ts`) / `(date_finished is not null or status = 'read')` for "has this been read", not `date_finished` alone.
- A day without a `daily_reading` row is absent, not zero-logged — don't treat missing days as zero when computing rates/averages, and don't count "today" in a per-day average/projection until it actually has a row (reading gets logged at day's end, not throughout it).
- Root-cause fixes over one-off patches: when a bug is systemic (e.g. a field only ever set by a batch script, never by the live write path), fix the write path, don't just backfill the one instance.

