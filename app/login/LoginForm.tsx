"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthError, AuthShell, authButtonClass, authInputClass } from "../shared/AuthShell";
import { modalLabelClass } from "../shared/formControls";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function LoginForm({ next, initialError }: { next: string; initialError: string | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [submitting, setSubmitting] = useState(false);

  async function handleGoogle() {
    setError(null);
    const { error } = await createSupabaseBrowserClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    // On success the browser is already navigating to Google.
    if (error) setError(error.message);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const { error } = await createSupabaseBrowserClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message);
      setSubmitting(false);
      return;
    }
    // Full navigation (not router.push) so the server renders with the new
    // session cookies from the very first request.
    window.location.href = next;
  }

  return (
    <AuthShell title="Sign in">
      <button
        type="button"
        onClick={handleGoogle}
        className="flex w-full items-center justify-center gap-2.5 rounded-full border border-gold bg-surface-1 px-6 py-3 text-base font-medium text-ink-warm shadow-sm transition hover:bg-hover"
      >
        <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        Continue with Google
      </button>
      <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wide text-ink-warm-faint">
        <span className="h-px flex-1 bg-gold" />
        or
        <span className="h-px flex-1 bg-gold" />
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={modalLabelClass()} htmlFor="login-email">Email</label>
          <input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass()} />
        </div>
        <div>
          <label className={modalLabelClass()} htmlFor="login-password">Password</label>
          <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={authInputClass()} />
        </div>
        <AuthError message={error} />
        <button type="submit" disabled={submitting} className={authButtonClass()}>
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
      <div className="mt-5 space-y-1.5 text-center text-sm text-ink-warm-muted">
        <p>
          <Link href="/forgot-password" className="hover:text-ink-warm">Forgot your password?</Link>
        </p>
        <p>
          Have an invite code? <Link href="/signup" className="font-medium text-ink-warm hover:underline">Create an account</Link>
        </p>
        <p>
          No invite? <Link href="/request-access" className="font-medium text-ink-warm hover:underline">Request access</Link>
        </p>
      </div>
    </AuthShell>
  );
}
