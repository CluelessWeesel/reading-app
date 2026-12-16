"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthError, AuthShell, authButtonClass, authInputClass } from "../shared/AuthShell";
import { modalLabelClass } from "../shared/formControls";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const { error } = await createSupabaseBrowserClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setSubmitting(false);
    if (error) {
      setError(error.message);
      return;
    }
    // Same message whether or not the address has an account, so this page
    // can't be used to find out who's signed up.
    setSent(true);
  }

  return (
    <AuthShell title="Reset your password">
      {sent ? (
        <p className="text-center text-sm leading-relaxed text-ink-warm-muted">
          If there&apos;s an account for <b className="text-ink-warm">{email.trim()}</b>, a reset link is on its way. Check your inbox
          (and spam).
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={modalLabelClass()} htmlFor="forgot-email">Email</label>
            <input id="forgot-email" type="email" autoComplete="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass()} />
          </div>
          <AuthError message={error} />
          <button type="submit" disabled={submitting} className={authButtonClass()}>
            {submitting ? "Sending..." : "Email me a reset link"}
          </button>
        </form>
      )}
      <p className="mt-5 text-center text-sm text-ink-warm-muted">
        <Link href="/login" className="hover:text-ink-warm">← Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
