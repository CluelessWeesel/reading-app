"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthError, AuthShell, authButtonClass, authInputClass } from "../shared/AuthShell";
import { modalLabelClass } from "../shared/formControls";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function SignupForm({ initialCode }: { initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, displayName, email, password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Couldn't create the account.");

      const { error } = await createSupabaseBrowserClient().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error("Account created, but signing in failed -- try signing in.");
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the account.");
      setSubmitting(false);
    }
  }

  return (
    <AuthShell title="Create your account">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={modalLabelClass()} htmlFor="signup-code">Invite code</label>
          <input
            id="signup-code"
            required
            autoFocus={!initialCode}
            autoCapitalize="characters"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className={`${authInputClass()} font-mono tracking-wider`}
          />
        </div>
        <div>
          <label className={modalLabelClass()} htmlFor="signup-name">Your name</label>
          <input id="signup-name" autoComplete="name" required autoFocus={Boolean(initialCode)} value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={authInputClass()} />
        </div>
        <div>
          <label className={modalLabelClass()} htmlFor="signup-email">Email</label>
          <input id="signup-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass()} />
        </div>
        <div>
          <label className={modalLabelClass()} htmlFor="signup-password">Password</label>
          <input id="signup-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={authInputClass()} />
          <p className="mt-1 text-xs text-ink-warm-faint">At least 8 characters.</p>
        </div>
        <AuthError message={error} />
        <button type="submit" disabled={submitting} className={authButtonClass()}>
          {submitting ? "Creating account..." : "Create account"}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-ink-warm-muted">
        Already have an account? <Link href="/login" className="font-medium text-ink-warm hover:underline">Sign in</Link>
      </p>
    </AuthShell>
  );
}
