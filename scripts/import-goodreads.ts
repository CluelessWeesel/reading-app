// Imports one person's Goodreads library export (My Books -> Import and
// export -> Export library) into a brand-new LibriDen account, creating the
// account first if there isn't one for that email.
//
// What goes where:
//   read                       -> Library (books), reviews private
//   currently-reading          -> Reading now (start date = the day it was
//                                 shelved -- Goodreads exports no start date)
//   to-read, to-purchase       -> TBR, not owned
//   books-i-have-on-kindle     -> TBR, owned as an ebook
// Anything already on the read shelf is left off the TBR.
//
// Dates: Goodreads only exports a finish date ("Date Read"). A read book
// with none -- or with a bulk-dump date (Jan 1 shared by 3+ books, the
// "everything I read in 2020" kind) -- becomes "read, date unknown":
// status 'read', no date_finished, no year_read. It's in the Library and
// all-time totals, but counts towards no year. --start pins the reader's
// tracked years (app_settings tracking_start, see lib/trackingYears.ts) to
// when they started finishing books consistently, since they have no daily
// logs for it to be worked out from.
//
// Goodreads keeps one row per book however many times it was read, with
// the latest date. Those rows (Read Count 2+) are imported once, flagged
// reread, and listed in data/imports/rereads_<name>.csv so the earlier
// reads can be added by hand. A book that appears twice in the export
// (two reads) keeps both; only the later one is flagged.
//
// Series come out of the Goodreads title ("Title (Series, #3)"). Genre is
// left blank; covers come from master/shared covers where one exists (the
// rest show up on /admin/covers). Formats are a best guess from the
// edition's binding. Goodreads has no word counts, so each book gets an
// estimate: its pages times a random 300-330 words a page (varied per book
// so totals don't look machine-made).
//
// Refuses to touch an account that already has books or TBR entries --
// this is for a first import, not a sync.
//
// Usage:
//   npm run import:goodreads -- --file=data/imports/x.csv --email=a@b.com --name=GW --start=2022-06-01          -- dry run
//   ... --write                                                                                                 -- applies
//   ... --env=.env.prod.local                                                                                   -- production

import { config } from "dotenv";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
import { createClient } from "@supabase/supabase-js";
import { parseCsv } from "./lib/parseCsv";
import { findSharedCover } from "../lib/sharedCover";
import { resolveAuthorId } from "../app/shared/resolveAuthorId";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const envArg = arg("env");
config({ path: path.join(process.cwd(), envArg ?? ".env.local"), quiet: true });

const WRITE = process.argv.includes("--write");
const FILE = arg("file");
const EMAIL = arg("email")?.trim().toLowerCase();
const NAME = arg("name")?.trim();
const START = arg("start");

if (!FILE || !EMAIL || !NAME || !START || !/^\d{4}-\d{2}-\d{2}$/.test(START)) {
  throw new Error("Pass --file=<csv> --email=<email> --name=<display name> --start=<YYYY-MM-DD>.");
}
if (!process.env.DATABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  throw new Error(`DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in ${envArg ?? ".env.local"}.`);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 10_000 });
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

type BookRow = {
  title: string;
  author: string | null;
  series: string | null;
  seriesNumber: number | null;
  yearReleased: number | null;
  pageCount: number | null;
  isbn: string | null;
  score: number | null;
  formatType: string | null;
  formatRaw: string | null;
  dateFinished: string | null;
  review: string | null;
  reread: boolean;
  reading: boolean;
  dateStarted: string | null;
  // For the report only.
  readCount: number;
  dumpDate: string | null;
};

type TbrRow = { title: string; author: string | null; pageCount: number | null; owned: boolean; ownedOrFormat: string | null; added: string };

const clean = (s: string) => s.replace(/[​‎﻿]/g, "").replace(/\s+/g, " ").trim();
const gDate = (s: string) => (s ? s.replace(/\//g, "-") : null);
const int = (s: string) => (s && Number.isFinite(Number(s)) ? Math.round(Number(s)) : null);

// "Title (Series, #3)" -> title + series + 3. "#0.1-0.5"-style ranges keep
// the series but no number; "(Series)" with no number is still a series.
function splitSeries(raw: string): { title: string; series: string | null; seriesNumber: number | null } {
  const t = clean(raw);
  const m = t.match(/^(.+?)\s*\(([^()]+?)(?:,?\s*#([\d.]+(?:-[\d.]+)?))?\)$/);
  if (!m) return { title: t, series: null, seriesNumber: null };
  const n = m[3] && !m[3].includes("-") ? Number(m[3]) : null;
  return { title: m[1].trim(), series: m[2].trim(), seriesNumber: n != null && Number.isFinite(n) ? n : null };
}

function reviewText(html: string): string | null {
  const text = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || null;
}

// Goodreads binding is the edition picked on the site, not necessarily how
// it was read -- a starting point to be corrected by hand.
function format(binding: string): { formatType: string | null; formatRaw: string | null } {
  const b = binding.toLowerCase();
  if (b.includes("kindle")) return { formatType: "ebook", formatRaw: "Kindle" };
  if (b === "ebook" || b.includes("nook")) return { formatType: "ebook", formatRaw: null };
  if (b.includes("audible")) return { formatType: "audio", formatRaw: "Audible" };
  if (b.includes("audio")) return { formatType: "audio", formatRaw: null };
  if (b.includes("hardcover") || b.includes("paperback") || b.includes("board book")) return { formatType: "physical", formatRaw: "Book" };
  return { formatType: null, formatRaw: null };
}

const estimatedWords = (pages: number | null) => (pages ? pages * (300 + Math.floor(Math.random() * 31)) : null);

const pairKey = (title: string, author: string | null) => `${title.toLowerCase()}|${(author ?? "").toLowerCase()}`;

function classify(rows: Record<string, string>[]) {
  const readRows = rows.filter((r) => r["Exclusive Shelf"] === "read");
  const perDay = new Map<string, number>();
  for (const r of readRows) if (r["Date Read"]) perDay.set(r["Date Read"], (perDay.get(r["Date Read"]) ?? 0) + 1);
  const isDump = (d: string) => /\/01\/01$/.test(d) && (perDay.get(d) ?? 0) >= 3;

  const books: BookRow[] = [];
  const tbr: TbrRow[] = [];
  const otherShelves = new Map<string, number>();

  for (const r of rows) {
    const shelf = r["Exclusive Shelf"];
    const { title, series, seriesNumber } = splitSeries(r["Title"]);
    const author = clean(r["Author"]) || null;
    const pageCount = int(r["Number of Pages"]);

    if (shelf === "read" || shelf === "currently-reading") {
      const reading = shelf === "currently-reading";
      const rating = Number(r["My Rating"]);
      const dumpDate = !reading && r["Date Read"] && isDump(r["Date Read"]) ? gDate(r["Date Read"]) : null;
      const isbn = (r["ISBN13"] || r["ISBN"]).replace(/[="]/g, "").trim() || null;
      books.push({
        title,
        author,
        series,
        seriesNumber,
        yearReleased: int(r["Original Publication Year"]) ?? int(r["Year Published"]),
        pageCount,
        isbn,
        // Half stars to match the app (Goodreads allows 4.75 and the like).
        score: !reading && rating > 0 ? Math.round(rating * 2) / 2 : null,
        ...format(r["Binding"]),
        dateFinished: reading || dumpDate ? null : gDate(r["Date Read"]),
        review: reading ? null : reviewText(r["My Review"]),
        reread: false,
        reading,
        dateStarted: reading ? gDate(r["Date Added"]) : null,
        readCount: int(r["Read Count"]) ?? 0,
        dumpDate,
      });
    } else if (shelf === "to-read" || shelf === "to-purchase" || shelf === "books-i-have-on-kindle") {
      const kindle = shelf === "books-i-have-on-kindle";
      tbr.push({ title, author, pageCount, owned: kindle, ownedOrFormat: kindle ? "ebook" : null, added: gDate(r["Date Added"])! });
    } else {
      otherShelves.set(shelf, (otherShelves.get(shelf) ?? 0) + 1);
    }
  }

  // Re-reads. Two rows for the same book = two reads: undated/earlier one
  // first, the later one flagged. A lone row with Read Count 2+ is the
  // latest read of something read before.
  const finished = books.filter((b) => !b.reading);
  const byPair = new Map<string, BookRow[]>();
  for (const b of finished) byPair.set(pairKey(b.title, b.author), [...(byPair.get(pairKey(b.title, b.author)) ?? []), b]);
  const needFirstRead: BookRow[] = [];
  for (const group of byPair.values()) {
    group.sort((a, b) => (a.dateFinished ?? "").localeCompare(b.dateFinished ?? ""));
    group.forEach((b, i) => (b.reread = i > 0));
    if (group.length === 1 && group[0].readCount >= 2) {
      group[0].reread = true;
      needFirstRead.push(group[0]);
    }
  }

  // TBR: skip anything already read, and keep the first of any title the
  // TBR would hold twice (tbr titles are unique per reader).
  const readPairs = new Set(books.map((b) => pairKey(b.title, b.author)));
  const seenTitles = new Set<string>();
  const skippedTbr: { title: string; why: string }[] = [];
  const keptTbr = tbr.filter((t) => {
    if (readPairs.has(pairKey(t.title, t.author))) return skippedTbr.push({ title: t.title, why: "already read" }), false;
    if (seenTitles.has(t.title.toLowerCase())) return skippedTbr.push({ title: t.title, why: "title already on the TBR" }), false;
    seenTitles.add(t.title.toLowerCase());
    return true;
  });

  return { books, tbr: keptTbr, skippedTbr, needFirstRead, otherShelves };
}

async function findOrCreateAccount(client: PoolClient): Promise<{ userId: string | null; created: boolean }> {
  const { rows } = await client.query<{ id: string }>(`select id from auth.users where lower(email) = $1`, [EMAIL]);
  if (rows[0]) {
    const userId = rows[0].id;
    const { rows: has } = await client.query<{ n: number }>(
      `select (select count(*) from books where user_id = $1) + (select count(*) from tbr where user_id = $1) as n`,
      [userId]
    );
    if (Number(has[0].n) > 0) throw new Error(`${EMAIL} already has books or TBR entries -- this importer is for a first import only.`);
    const { rowCount } = await client.query(`select 1 from profiles where user_id = $1`, [userId]);
    if (!rowCount) throw new Error(`${EMAIL} has a login but no profile -- sort that out first.`);
    return { userId, created: false };
  }
  if (!WRITE) return { userId: null, created: true };

  // No password: they sign in with Google (same email), or set one with
  // "Forgot password". email_confirm so Google sign-in links to it.
  const { data, error } = await admin.auth.admin.createUser({ email: EMAIL, email_confirm: true, user_metadata: { display_name: NAME } });
  if (error || !data.user) throw new Error(`Couldn't create the account: ${error?.message}`);
  return { userId: data.user.id, created: true };
}

async function uniqueHandle(client: PoolClient, name: string): Promise<string> {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "reader";
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? base : `${base.slice(0, 26)}-${n}`;
    const { rowCount } = await client.query(`select 1 from profiles where handle = $1`, [candidate]);
    if (!rowCount) return candidate;
  }
  throw new Error("Couldn't find a free handle.");
}

async function main() {
  const rows = parseCsv(readFileSync(path.resolve(FILE!), "utf8"));
  const { books, tbr, skippedTbr, needFirstRead, otherShelves } = classify(rows);
  const finished = books.filter((b) => !b.reading);
  const dated = finished.filter((b) => b.dateFinished);
  const beforeStart = dated.filter((b) => b.dateFinished! < START!);

  console.log(`\n${NAME} <${EMAIL}> -- ${rows.length} rows in ${path.basename(FILE!)}`);
  console.log(`Tracked years start: ${START}`);
  console.log(`\nLibrary: ${finished.length} read`);
  console.log(`  with a finish date:        ${dated.length}  (${beforeStart.length} of them before ${START}, kept as history)`);
  console.log(`  date unknown:              ${finished.length - dated.length}  (${finished.filter((b) => b.dumpDate).length} had a bulk-dump date)`);
  for (const d of [...new Set(finished.map((b) => b.dumpDate).filter(Boolean))]) {
    console.log(`    dump date ${d}: ${finished.filter((b) => b.dumpDate === d).length} books -> date unknown`);
  }
  console.log(`  rated:                     ${finished.filter((b) => b.score != null).length}`);
  console.log(`  reviews (all private):     ${finished.filter((b) => b.review).length}`);
  console.log(`  series picked out:         ${books.filter((b) => b.series).length}`);
  console.log(`  format guessed:            ${books.filter((b) => b.formatType).length} (${["physical", "ebook", "audio"].map((f) => `${f} ${books.filter((b) => b.formatType === f).length}`).join(", ")})`);
  console.log(`  flagged re-read:           ${finished.filter((b) => b.reread).length}  (${needFirstRead.length} need a first-read date from you)`);
  console.log(`Reading now: ${books.filter((b) => b.reading).map((b) => `${b.title} (since ${b.dateStarted})`).join("; ") || "none"}`);
  console.log(`TBR: ${tbr.length} (${tbr.filter((t) => t.owned).length} owned on Kindle)`);
  for (const s of skippedTbr) console.log(`  skipped "${s.title}": ${s.why}`);
  if (otherShelves.size) console.log(`Not imported (unknown shelf): ${[...otherShelves].map(([k, v]) => `${k} ${v}`).join(", ")}`);
  const yearCounts = new Map<string, number>();
  for (const b of dated) yearCounts.set(b.dateFinished!.slice(0, 4), (yearCounts.get(b.dateFinished!.slice(0, 4)) ?? 0) + 1);
  console.log(`Finished by year: ${[...yearCounts].sort().map(([y, n]) => `${y} ${n}`).join(", ")}`);

  const rereadsFile = path.join(process.cwd(), "data", "imports", `rereads_${NAME}.csv`);
  writeFileSync(
    rereadsFile,
    "Title,Author,Latest read (imported),First read date (fill in)\n" +
      needFirstRead.map((b) => [b.title, b.author ?? "", b.dateFinished ?? "unknown", ""].map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n") +
      "\n"
  );
  console.log(`Re-reads list: ${path.relative(process.cwd(), rereadsFile)}`);

  const client = await pool.connect();
  let createdUserId: string | null = null;
  try {
    let covers = 0;
    const coverFor = new Map<string, string>();
    for (const b of [...books, ...tbr]) {
      const key = pairKey(b.title, b.author);
      if (coverFor.has(key)) continue;
      const c = await findSharedCover(client, b.title, b.author);
      if (c) coverFor.set(key, c);
    }
    covers = [...books, ...tbr].filter((b) => coverFor.has(pairKey(b.title, b.author))).length;
    console.log(`Covers found from other accounts / masters: ${covers} of ${books.length + tbr.length}`);

    const account = await findOrCreateAccount(client);
    if (!WRITE) {
      console.log(account.created ? `\nWould create the account for ${EMAIL}.` : `\nAccount exists for ${EMAIL} (empty).`);
      console.log("Dry run -- pass --write to apply.");
      return;
    }
    if (account.created) createdUserId = account.userId;
    const userId = account.userId!;

    await client.query("BEGIN");
    if (account.created) {
      const handle = await uniqueHandle(client, NAME!);
      await client.query(`insert into profiles (user_id, display_name, handle) values ($1, $2, $3)`, [userId, NAME, handle]);
      console.log(`Created ${NAME} (@${handle}).`);
    }
    await client.query(
      `insert into app_settings (user_id, key, value) values ($1, 'tracking_start', $2)
       on conflict (user_id, key) do update set value = excluded.value`,
      [userId, START]
    );

    for (const b of books) {
      const authorId = await resolveAuthorId(client, b.author);
      const { rows: ins } = await client.query<{ book_id: number }>(
        `insert into books (user_id, title, author, author_id, series, series_number, year_released, page_count, isbn, score,
                            format_type, format_raw, date_started, date_finished, year_read, status, review, reread, cover_url, word_count)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
         returning book_id`,
        [
          userId,
          b.title,
          b.author,
          authorId,
          b.series,
          b.seriesNumber,
          b.yearReleased,
          b.pageCount,
          b.isbn,
          b.score,
          b.formatType,
          b.formatRaw,
          b.dateStarted,
          b.dateFinished,
          b.dateFinished ? Number(b.dateFinished.slice(0, 4)) : null,
          b.reading ? "reading" : "read",
          b.review,
          b.reread,
          coverFor.get(pairKey(b.title, b.author)) ?? null,
          estimatedWords(b.pageCount),
        ]
      );
      if (b.reading) {
        await client.query(`insert into current_books (user_id, book_id, position) values ($1, $2, 0)`, [userId, ins[0].book_id]);
      }
    }

    for (const t of tbr) {
      const authorId = await resolveAuthorId(client, t.author);
      await client.query(
        `insert into tbr (user_id, title, author, author_id, page_count, word_count, owned, owned_or_format, cover_url, created_at, owned_added_at, unowned_added_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::date, case when $7 then $10::date end, case when not $7 then $10::date end)`,
        [userId, t.title, t.author, authorId, t.pageCount, estimatedWords(t.pageCount), t.owned, t.ownedOrFormat, coverFor.get(pairKey(t.title, t.author)) ?? null, t.added]
      );
    }

    await client.query("COMMIT");
    console.log(`\nImported ${books.length} books and ${tbr.length} TBR entries for ${NAME}.`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    // The login lives outside the transaction -- don't leave one behind
    // with no profile.
    if (createdUserId) await admin.auth.admin.deleteUser(createdUserId).catch(() => {});
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
