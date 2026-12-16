import "server-only";
import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "@/lib/db";

// No 0/O or 1/I/L, so a code read aloud or off a phone screen can't be
// mistyped. 8 characters from 31 is ~8.5e11 combinations.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generateCode(): string {
  const chars = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

// Inserts a fresh code, retrying on the (astronomically unlikely) collision.
export async function createInviteCode(
  opts: { createdBy: string; note: string | null; maxUses: number | null; expiresAt: string | null },
  client: PoolClient | typeof pool = pool
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode();
    const { rowCount } = await client.query(
      `insert into invite_codes (code, created_by, note, max_uses, expires_at) values ($1, $2, $3, $4, $5)
       on conflict (code) do nothing`,
      [code, opts.createdBy, opts.note, opts.maxUses, opts.expiresAt]
    );
    if (rowCount === 1) return code;
  }
  throw new Error("Couldn't generate a unique invite code.");
}
