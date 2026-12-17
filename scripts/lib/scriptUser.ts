import type { Pool } from "pg";

// For scripts that work on one person's data (an import, a sync): reads
// --user=<email> from the command line and resolves it to that account's
// id. Throws rather than guessing -- with several accounts there's no safe
// default owner.
export async function scriptUserId(pool: Pool): Promise<string> {
  const arg = process.argv.find((a) => a.startsWith("--user="));
  const email = arg?.split("=")[1]?.trim();
  if (!email) throw new Error("Pass --user=<email> -- the account whose data this script works on.");
  const { rows } = await pool.query<{ id: string }>(`select id from auth.users where lower(email) = lower($1)`, [email]);
  if (rows.length === 0) throw new Error(`No account with email ${email}.`);
  return rows[0].id;
}
