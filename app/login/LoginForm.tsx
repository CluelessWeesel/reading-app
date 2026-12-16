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
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={modalLabelClass()} htmlFor="login-email">Email</label>
          <input id="login-email" type="email" autoComplete="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass()} />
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
