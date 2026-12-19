// Fills in missing covers on one account's books and TBR from covers other
// accounts already picked for the same book -- the same rule the live
// add-to-TBR / start-book paths apply (lib/sharedCover.ts), for rows that
// arrived without one (an import, or books added before covers were
// shared). Only touches rows with no cover; never replaces one.
//
// Usage:
//   npm run backfill:shared-covers -- --user=<email>                 -- dry run
//   npm run backfill:shared-covers -- --user=<email> --write         -- applies
//   ... --env=.env.prod.local                                        -- production

import { config } from "dotenv";
import path from "node:path";
import { Pool } from "pg";
import { scriptUserId } from "./lib/scriptUser";
import { findSharedCover } from "../lib/sharedCover";

const envArg = process.argv.find((a) => a.startsWith("--env="))?.split("=")[1];
config({ path: path.join(process.cwd(), envArg ?? ".env.local") });

const WRITE = process.argv.includes("--write");

if (!process.env.DATABASE_URL) {
  throw new Error(`DATABASE_URL is not set. Add it to ${envArg ?? ".env.local"}.`);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10_000,
});

async function main() {
  const userId = await scriptUserId(pool);

  for (const table of ["books", "tbr"] as const) {
    const idCol = table === "books" ? "book_id" : "id";
    const { rows } = await pool.query<{ id: number; title: string; author: string | null }>(
      `select ${idCol} as id, title, author from ${table} where user_id = $1 and cover_url is null order by title`,
      [userId]
    );
    let filled = 0;
    for (const r of rows) {
      const cover = await findSharedCover(pool, r.title, r.author);
      if (!cover) continue;
      filled++;
      console.log(`  ${table}: ${r.title} -- ${r.author}`);
      if (WRITE) {
        await pool.query(`update ${table} set cover_url = $1 where ${idCol} = $2 and user_id = $3 and cover_url is null`, [
          cover,
          r.id,
          userId,
        ]);
      }
    }
    console.log(`${table}: ${filled} of ${rows.length} coverless rows ${WRITE ? "filled" : "would be filled"}.`);
  }
  if (!WRITE) console.log("Dry run -- pass --write to apply.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
