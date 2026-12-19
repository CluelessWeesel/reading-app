# Multi-user accounts plan

The Weeselry is currently single-user: one shared passcode (`proxy.ts`, `lib/sitePasscode.ts`) and no notion of who owns a row. This plan turns it into a site with real accounts for family and invited friends, where each person can share chosen sections with others read-only.

Build it in chunks. Each chunk ends with a working site that is deployed and used before the next one starts. Tick chunks off at the bottom as they land.

## Decisions already made

- **Login:** Supabase Auth with both Google sign-in and email + password (with password reset).
- **Sign-up is gated, two ways:**
  - Invite codes the owner creates on an admin page. Single-use or multi-use with a limit, optional expiry, can be switched off. Track who used which code.
  - A "Request access" form (name, email, short note). Requests land on the admin page; approving sends an email with a sign-up link. Needs a real email provider (Resend free tier) because Supabase's built-in SMTP is rate limited to a few emails an hour.
- **Sharing:** each user has a settings page with per-section toggles (eg library, rankings, tiers, stats, TBR, Weesels, stories, daily log). Other logged-in users can view only the sections switched on, read-only. Nothing is public to logged-out visitors.
- **Setup data:** new accounts start with a copy of the defaults (rating categories and templates, reflection prompts, Weesel award categories) and can then edit their own copy without affecting anyone else.
- **Privacy:** a short plain-language privacy page (what is stored, never sold or shared, who can see what, how to delete) plus a working "delete my account and all my data" button. Google's OAuth consent screen also needs the privacy page URL.
- **Donations:** not for now. Vercel Hobby forbids commercial use and a donation link likely counts. If added later, move to Vercel Pro at the same time.
- **Cost target:** stay on free tiers (Supabase Free, Vercel Hobby) as long as possible, but build so it scales without a rewrite (see "Scaling notes").

## Key facts about the current code

- All DB access is server-side through a direct `pg` Pool (`lib/db.ts`) using `DATABASE_URL`. That connection **bypasses Row Level Security**, so RLS will not protect anything here. Every query must be scoped by `user_id` in code. RLS is enabled with no policies on the tables, which is fine and should stay (it blocks the public Supabase API).
- About 236 `.query(` calls across 78 files in `app/` and `lib/`. Scripts in `scripts/` also query the DB.
- No personal data is hard-coded in the app code.
- Next.js 16 uses `proxy.ts` in place of `middleware.ts`. Read `node_modules/next/dist/docs/` before wiring auth (see AGENTS.md).
- Migration `0010` uses `ALTER CONSTRAINT ... DEFERRABLE` on a unique constraint, which only works on Postgres 17+. Supabase is fine; a local Postgres 16 needs the constraint dropped and re-added instead.

## Table classification

**Personal: add `user_id uuid not null references auth.users(id) on delete cascade` to every one**, plus an index on `user_id`. Add it even to child tables that could be reached through `books`, so every query can filter directly and delete-account is a simple cascade.

books, tbr, current_books, daily_reading, book_rankings, book_ratings, book_tiers, tier_moves, rank_changes, score_changes, book_narrators, book_graph_placement, gateway_node_placement, gateway_node_photos, series_rankings, series_rank_changes, prompt_answers, reading_goals, generated_stories, rambler_reviews, app_settings, weesels, weesel_years, weesel_amendments, weesel_ceremony_progress, weesel_watchlist

**Per-user config, seeded from defaults (also get `user_id`):** prompts, rating_categories, rating_templates, weesel_categories. Their text primary keys or unique constraints need `user_id` added (see below), and foreign keys that point at them become composite or move to surrogate ids.

**Shared reference data (no `user_id`):** authors, narrators, series. Decide in chunk 3 who may edit shared names and photos (simplest: anyone can create, only the owner/admin can edit).

**Undecided:** genres. `books.genre` and `tbr.genre` reference `genres(genre)`, and genres map to rating templates. Start shared, revisit in chunk 4 if people want their own.

### Unique constraints and keys that must include `user_id`

| Table | Current | Becomes |
|---|---|---|
| app_settings | PK (key) | PK (user_id, key) |
| book_rankings | unique (list_id, rank) deferrable | unique (user_id, list_id, rank) deferrable |
| generated_stories | unique (story_type, period) | unique (user_id, story_type, period) |
| rambler_reviews | unique (review_subject, category) | unique (user_id, review_subject, category) |
| reading_goals | PK (year) | PK (user_id, year) |
| series_rankings | unique (list_name, rank) deferrable, unique (list_name, series) | both gain user_id |
| tbr | unique (title) | unique (user_id, title) |
| weesel_years | PK (year) | PK (user_id, year), and FKs from weesel_amendments etc. follow |
| weesel_ceremony_progress | PK (year, category_id) | PK (user_id, year, category_id) |
| weesel_categories | unique (name), unique (prestige_order) | both gain user_id |
| weesels | unique (year, category, nominee) | unique (user_id, year, category, nominee) |
| gateway_node_placement | PK (node_key) | PK (user_id, node_key) |
| gateway_node_photos | PK (node_key) | PK (user_id, node_key) |
| prompts, rating_categories, rating_templates | text keys | gain user_id |

Check actual constraint names in the DB before altering (`select conname from pg_constraint where conrelid = 'table'::regclass`), as CLAUDE.md says. Any `ON CONFLICT (...)` clause in the code must be updated to match the new constraints or inserts will start failing.

## Chunks

### Chunk 0: dev environment

Goal: stop testing on real reading data.

- Create a second Supabase project (dev). Free plan allows 2 projects, so dev + prod fits exactly. Apply all migrations to it and load some test data (or a sanitised copy).
- In Vercel, set `DATABASE_URL` (and later the Supabase Auth keys) per environment: Production uses the real project, Preview uses dev. Every pushed branch then gets a preview link on the dev database.
- Local `.env.local` points at dev by default. Keep the prod connection string somewhere separate and use it deliberately.
- Update CLAUDE.md: "all testing happens against real production data" is no longer true; describe the dev/prod split.

### Chunk 1: accounts and sign-up

Goal: real logins replace the passcode. Data is untouched and still effectively single-owner.

- Add `@supabase/ssr` and `@supabase/supabase-js`. Server helper that reads the session from cookies and returns the user id. Use `getUser()` (or `getClaims()`), never trust `getSession()` alone on the server.
- Replace the `site_auth` cookie check in `proxy.ts` with a Supabase session check (refresh the session there). Keep the same behaviour: API routes return 401, pages redirect to `/login?next=...`.
- Pages: `/login` (Google button + email/password), `/signup` (needs a valid invite code or an approved request token), `/forgot-password`, `/reset-password`, `/auth/callback` for OAuth.
- Turn off open sign-up in Supabase. Sign-up goes through a server route that validates the code first and then creates the user with the service role key, or uses `inviteUserByEmail` for approved requests.
- New tables (migration): `profiles` (user_id PK, display_name, is_admin, created_at), `invite_codes` (code, created_by, max_uses, uses, expires_at, active), `invite_code_uses` (code, user_id, used_at), `access_requests` (id, name, email, note, status, created_at, decided_at).
- `/admin` page (admin only): create and switch off codes, see who used them, approve or decline requests.
- Email: connect Resend as custom SMTP in Supabase Auth settings, and use it for approval emails.
- Google: OAuth client in Google Cloud, consent screen with app name and privacy page URL, redirect URL added in Supabase.
- Create the owner's account, mark `is_admin = true`, remove `SITE_PASSCODE`, `lib/sitePasscode.ts` and the `/unlock` route.
- Scripts that hit the HTTP API with the `site_auth` cookie need a new way in (see CLAUDE.md "Working with the dev server").

### Chunk 2: data ownership

Goal: every personal row belongs to someone and every query is scoped. Biggest chunk, so split it into sub-chunks by area and ship each one:

- 2a: books, tbr, current_books, daily_reading, book_narrators, reading_goals, app_settings (the core reading and logging flow)
  - Cover copy-on-add (see "Pictures" below) lands here: when a book is added to TBR or started, copy `cover_url` from any existing books/tbr row for the same normalised title + author, across all users.
- 2b: rankings, tiers, ratings, score and rank change logs, series rankings, graph and gateway placement and photos
- 2c: Weesels (all weesel_* tables), prompts and prompt_answers, generated_stories, rambler_reviews

For each sub-chunk:

1. Migration: add `user_id` as nullable, backfill every existing row to the owner's user id, then set `not null`, add the index, and rebuild the constraints listed above.
2. Change every query touching those tables to filter on `user_id` (reads) or set it (writes). Pass the user id from the server auth helper. Never take it from the request body.
3. Pay special attention to multi-row rank-shift updates (book_rankings, series_rankings, book_tiers positions): the shift must only touch the current user's rows.
4. Update the `scripts/` that touch those tables to take a user id (eg `--user <uuid>`, defaulting to the owner).
5. Verify with two test users on the dev database: user B must see nothing of user A's, and writes by B must not move A's rankings.

Suggested pattern to make forgetting the filter harder: a small `lib/userDb.ts` with helpers that require a `userId` argument, used by new and rewritten code. Then grep for any remaining direct `pool.query` on personal tables.

### Chunk 3: starter setup for new accounts

**Done for launch (Dec 2026):** tier board works from an empty board with default capacities; years and the all-time start come from each reader's own data (`lib/trackingYears.ts`), which also fixed 2027 never appearing; per-reader library/awards names (`lib/names.ts`, /account) and site name LibriDen; every page checked for an empty and a one-book account. **Decision:** the config tables (prompts, rating categories/templates, Weesel categories, genres) stay shared, read-only defaults for now -- nothing in the app edits them, so per-user copies wait until there's a settings UI to edit them with. The items below that assume per-user copies are deferred until then.


- On account creation, copy the default prompts, rating categories and templates, and Weesel categories into the new user's rows. Keep the defaults in a seed SQL file or a `defaults` owner, not hard-coded in components.
- Settings pages so users can edit their own prompts and categories.
- Decide edit rules for shared authors, narrators and series.
- Check every page works for a brand-new user with zero books (empty states, divide-by-zero in stats, charts with no data).
- Known new-account gaps found while scoping chunk 2:
  - Tier board: capacities are a percentage of books already placed, so with zero placed every tier has capacity 0 and the first book can't be placed. New accounts also need default `tier_capacity_*` settings.
  - Home and stats hard-code `YEARS = [2023, 2024, 2025, 2026]` and `START_DATE = "2023-01-01"` (the owner's history); these should come from each user's own data.
  - Ranking list ids: the owner's lists are `list_1`..`list_4`; new users get `year-<Y>` ids minted on first insert (works, just inconsistent naming).
- Automatic cover lookup and photo upload (see "Pictures" below), so family members never have to deal with image links.

### Chunk 4: sharing, privacy and account deletion

**Decisions (Dec 2026):**
- **Audience:** a section switched on is visible to every signed-in account (small, invite-only site). No per-person picking yet.
- **Sections that can be shared (all off by default):** Library, Rankings, Weesels, Stats, TBR, Tiers, Stories. The daily log is never shared.
- **Addresses:** each account picks a short handle on /account (defaults from their name), e.g. `/u/sarah/library`.
- **Delete my account:** immediate, after typing DELETE.
- **Build order:** 4a = handles, sharing settings, People page, read-only Library/Rankings/Weesels/Stats. 4b = TBR, Tiers, Stories. 4c = privacy page (/privacy, public) + delete account (POST /api/account/delete; cascades via user_id FKs; admins refused). All three built and tested Dec 2026.
- **Parked for later (~mid 2027): circles.** Named groups that come from invites -- each invite code belongs to a circle and signing up with it puts you in that circle; sharing becomes "people in my circles", so a friend of a friend doesn't see unrelated people's sections. Adds `circles` / `circle_members` and `invite_codes.circle_id`, plus letting non-admins create capped invites into their own circle. Build 4a's visibility check as one function (`canView(viewer, owner, section)`) so circles slot in there without touching the pages.


- `profile_sharing` table: user_id, section, visible. Settings page with a toggle per section.
- Read-only views of another user's sections, eg `/u/[username]/library`. Reuse existing components in a read-only mode with no edit buttons, and make sure the API routes refuse writes against anyone else's data regardless of UI.
- A people page listing family/friends whose sections are visible to you.
- Privacy page and "delete my account" (cascades through `user_id` foreign keys, plus deleting the auth user).
- Revisit genres (shared vs per-user).

## Pictures

Pasting an image URL works for the owner but is too fiddly for family. Agreed direction:

- [x] Done (Dec 2026): `lib/sharedCover.ts`, used by add-to-TBR and start-book; ties go to an admin's cover, then the most-used. `npm run backfill:shared-covers -- --user=<email>` fills an imported account.
- **Book covers: shared by copy.** When anyone adds a book (TBR or start), copy the cover URL from the same book (normalised title + author) on any account. It's a copy, not a link: each user can change their own cover without affecting anyone else, and later changes don't propagate. No opt-in "default" setting for now.
- **Automatic cover lookup** (Open Library / Google Books, by ISBN or title + author) so most books get a cover with no pasting, even the first copy. Pasting stays as the override.
- **Upload button** for photos that only exist on someone's phone (mostly gateway starter photos of real people), stored in Supabase Storage (on the free plan).
- **Authors, narrators, series** are shared tables, so their photos are already shared by everyone.
- **Gateway starter photos stay per-user** (`gateway_node_photos`): "Dad" means something different on each account.
- **To discuss later:** the owner adding and managing photos on family members' accounts (mum, sisters), eg an admin or "family helper" permission.

## Names

- **Site name: LibriDen** ("libri" = books + a reading den; written with a capital D so it isn't read as "lib-riden"). Domains: **libri-den.com** as the main address, **libriden.com** redirecting to it. Lives in one constant (`SITE_NAME` in `app/shared/AuthShell.tsx` for now). Used where no one is logged in or for the whole site: browser tab, login and sign-up pages, share images. The owner's own library keeps the name "The Weeselry".
- **Per-user library name and awards name:** each account names its own library (owner: "The Weeselry") and its awards (owner: "Weesels"). Stored in `app_settings`, so they become per-user in chunk 2a. New accounts default to something plain ("<Name>'s Library", "Book Awards") and can rename in settings. Viewing someone's shared sections shows their names.
- About 25 hard-coded spots (nav, home header, /weesels pages, ceremony, share-image routes, wrapped/recap text) move to one helper that returns these names. Done in chunk 3, or earlier while still single-user since it changes nothing visible.
- Rename the `/weesels` route to `/awards`, redirecting the old URLs.
- Already-generated stories keep "Weesels" baked in, which is fine for the owner; new users' stories generate with their own names.

## Scaling notes

- `lib/db.ts` notes the Supabase session-mode pooler caps the project at 15 clients. On Vercel, each serverless instance gets its own Pool, so more users means more instances means connection exhaustion. Switch the app to the transaction-mode pooler (port 6543) during chunk 1 or 2. Transaction mode does not support named prepared statements, so check how `pg` is used (plain parameterised `pool.query` is fine). Scripts can stay on session mode.
- Index `user_id` on every personal table (and composite indexes where queries filter on `user_id` plus a date or year).
- Data per user is small (a heavy reader is a few MB; covers are URLs), so Supabase Free's 500 MB fits hundreds of users. Free projects pause after a week without activity, which an active user base prevents.
- Rough paid costs if it grows: Supabase Pro about US$25/month, Vercel Pro about US$20/month. Check current pricing at the time.

## Progress

- [x] Chunk 0: dev environment
- [x] Chunk 1: accounts and sign-up (Google sign-in live Dec 2026: one published Google client serves dev + live; consent screen shows the Supabase domain until Google branding is verified)
- [x] Chunk 2a: core reading data scoped
- [x] Chunk 2b: rankings and tiers scoped
- [x] Chunk 2c: Weesels, prompts, stories scoped
- [x] Chunk 3: starter setup (per-user editable config deferred)
- [x] Chunk 4: sharing, privacy, deletion (circles parked; genres stay shared)
