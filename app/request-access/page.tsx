"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthError, AuthShell, authButtonClass, authInputClass } from "../shared/AuthShell";
import { modalLabelClass } from "../shared/formControls";

export default function RequestAccessPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/request-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, note }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Couldn't send your request.");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send your request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell title="Request access">
      {sent ? (
        <p className="text-center text-sm leading-relaxed text-ink-warm-muted">
          Thanks, {name.trim()} -- your request is in. You&apos;ll get a sign-up link at <b className="text-ink-warm">{email.trim()}</b> if
          it&apos;s approved.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm leading-relaxed text-ink-warm-muted">This site is invite-only. Leave your details and the owner will get back to you.</p>
          <div>
            <label className={modalLabelClass()} htmlFor="request-name">Your name</label>
            <input id="request-name" autoComplete="name" autoFocus required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={authInputClass()} />
          </div>
          <div>
            <label className={modalLabelClass()} htmlFor="request-email">Email</label>
            <input id="request-email" type="email" autoComplete="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass()} />
          </div>
          <div>
            <label className={modalLabelClass()} htmlFor="request-note">How do you know the owner? (optional)</label>
            <textarea id="request-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={authInputClass()} />
          </div>
          <AuthError message={error} />
          <button type="submit" disabled={submitting} className={authButtonClass()}>
            {submitting ? "Sending..." : "Send request"}
          </button>
        </form>
      )}
      <p className="mt-5 text-center text-sm text-ink-warm-muted">
        <Link href="/login" className="hover:text-ink-warm">← Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
