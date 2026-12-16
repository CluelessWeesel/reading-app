"use client";

import { useState } from "react";
import { AuthError, AuthShell, authButtonClass, authInputClass } from "../shared/AuthShell";
import { modalLabelClass } from "../shared/formControls";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

// Reached from the emailed reset link via /auth/callback, which has already
// signed the user in with a recovery session -- so this only has to set the
// new password on the current user.
export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Those passwords don't match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const { error } = await createSupabaseBrowserClient().auth.updateUser({ password });
    if (error) {
      setError(error.message);
      setSubmitting(false);
      return;
    }
    window.location.href = "/";
  }

  return (
    <AuthShell title="Choose a new password">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={modalLabelClass()} htmlFor="reset-password">New password</label>
          <input id="reset-password" type="password" autoComplete="new-password" autoFocus required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={authInputClass()} />
        </div>
        <div>
          <label className={modalLabelClass()} htmlFor="reset-confirm">Type it again</label>
          <input id="reset-confirm" type="password" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={authInputClass()} />
        </div>
        <AuthError message={error} />
        <button type="submit" disabled={submitting} className={authButtonClass()}>
          {submitting ? "Saving..." : "Save new password"}
        </button>
      </form>
    </AuthShell>
  );
}
