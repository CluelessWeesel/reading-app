import "server-only";
import { createClient } from "@supabase/supabase-js";

// Full-access Supabase client (secret key) for privileged Auth operations
// only: creating accounts after an invite code checks out, inviting approved
// requests, deleting accounts. Never import this from client code.
export function createSupabaseAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
