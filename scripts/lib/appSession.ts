// A signed-in Cookie header for one account, for scripts (and local checks)
// that call the running app's HTTP API -- the replacement for the old
// site_auth passcode cookie. Uses the secret key to mint a one-time
// magic-link token and redeems it straight away, so no password is needed
// and no email is sent.
//
// As a module:  const cookie = await appSessionCookie("someone@example.com")
// From a shell: npx tsx scripts/lib/appSession.ts someone@example.com
//   (prints the Cookie header value, for curl -b "...")

import { config } from "dotenv";
import path from "node:path";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

config({ path: path.join(process.cwd(), ".env.local"), quiet: true });

export async function appSessionCookie(email: string): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !publishableKey || !secretKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY must be set in .env.local.");
  }

  const admin = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw new Error(`Couldn't create a session for ${email}: ${error.message}`);

  // Collect the auth cookies the SSR client would set in a browser.
  const jar = new Map<string, string>();
  const client = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => cookies.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error: verifyError } = await client.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: "magiclink" });
  if (verifyError) throw new Error(`Couldn't sign in as ${email}: ${verifyError.message}`);

  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

if (process.argv[1]?.endsWith("appSession.ts")) {
  const email = process.argv[2];
  if (!email) {
    console.error("Usage: npx tsx scripts/lib/appSession.ts <email>");
    process.exit(1);
  }
  appSessionCookie(email).then(
    (cookie) => console.log(cookie),
    (err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    }
  );
}
