"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Names } from "../shared/NamesContext";
import { fraunces } from "../shared/fonts";
import { fieldClass, modalLabelClass } from "../shared/formControls";

type Status = { kind: "ok" | "error"; message: string } | null;

function StatusLine({ status }: { status: Status }) {
  if (!status) return null;
  return (
    <p className={`text-sm ${status.kind === "ok" ? "text-ink-warm-muted" : "text-red-600 dark:text-red-400"}`}>{status.message}</p>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="surface-flat space-y-3 rounded-2xl p-5">
      <h2 className={`${fraunces.className} text-lg font-semibold text-ink-warm`}>{title}</h2>
      {children}
    </section>
  );
}

const saveButtonClass =
  "rounded-full bg-accent px-5 py-1.5 text-sm font-semibold text-on-accent shadow-sm transition disabled:opacity-50";

export function AccountView({ displayName, email, names }: { displayName: string; email: string; names: Names }) {
  const router = useRouter();
  const [libraryName, setLibraryName] = useState(names.libraryName);
  const [awardsName, setAwardsName] = useState(names.awardsName);
  const [namesStatus, setNamesStatus] = useState<Status>(null);
  const [name, setName] = useState(displayName);
  const [nameStatus, setNameStatus] = useState<Status>(null);
  const [newEmail, setNewEmail] = useState(email);
  const [emailStatus, setEmailStatus] = useState<Status>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordStatus, setPasswordStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNameStatus(null);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ display_name: name }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Couldn't save your name.");
      setNameStatus({ kind: "ok", message: "Saved." });
      // The nav shows the name too -- re-render the layout with the new one.
      router.refresh();
    } catch (err) {
      setNameStatus({ kind: "error", message: err instanceof Error ? err.message : "Couldn't save your name." });
    } finally {
      setBusy(false);
    }
  }

  async function saveNames(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNamesStatus(null);
    try {
      for (const [key, value] of [
        ["library_name", libraryName.trim()],
        ["awards_name", awardsName.trim()],
      ]) {
        const res = await fetch("/api/app-settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key, value }),
        });
        if (!res.ok) throw new Error("Couldn't save the names.");
      }
      setNamesStatus({ kind: "ok", message: "Saved." });
      // The nav and headers show these too.
      router.refresh();
    } catch (err) {
      setNamesStatus({ kind: "error", message: err instanceof Error ? err.message : "Couldn't save the names." });
    } finally {
      setBusy(false);
    }
  }

  async function saveEmail(e: React.FormEvent) {
    e.preventDefault();
    if (newEmail.trim() === email) return;
    setBusy(true);
    setEmailStatus(null);
    const { error } = await createSupabaseBrowserClient().auth.updateUser(
      { email: newEmail.trim() },
      { emailRedirectTo: `${window.location.origin}/auth/callback?next=/account` }
    );
    setBusy(false);
    setEmailStatus(
      error
        ? { kind: "error", message: error.message }
        : {
            kind: "ok",
            message: `Check ${newEmail.trim()} (and possibly ${email}) for a confirmation link -- the change applies once it's clicked.`,
          }
    );
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setPasswordStatus({ kind: "error", message: "Those passwords don't match." });
      return;
    }
    setBusy(true);
    setPasswordStatus(null);
    const { error } = await createSupabaseBrowserClient().auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setPasswordStatus({ kind: "error", message: error.message });
      return;
    }
    setPassword("");
    setConfirm("");
    setPasswordStatus({ kind: "ok", message: "Password changed." });
  }

  async function signOut() {
    await createSupabaseBrowserClient().auth.signOut();
    window.location.href = "/login";
  }

  return (
    <div className="space-y-5">
      <h1 className={`${fraunces.className} text-3xl font-semibold text-ink-warm sm:text-4xl`}>Your account</h1>

      <Section title="Name">
        <form onSubmit={saveName} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <label className={modalLabelClass()} htmlFor="account-name">Shown to people you share with</label>
            <input id="account-name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={fieldClass()} />
          </div>
          <button type="submit" disabled={busy || name.trim() === displayName} className={saveButtonClass}>
            Save
          </button>
        </form>
        <StatusLine status={nameStatus} />
      </Section>

      <Section title="Your library">
        <form onSubmit={saveNames} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={modalLabelClass()} htmlFor="account-library-name">Library name</label>
              <input id="account-library-name" required maxLength={60} value={libraryName} onChange={(e) => setLibraryName(e.target.value)} className={fieldClass()} />
            </div>
            <div>
              <label className={modalLabelClass()} htmlFor="account-awards-name">Awards name</label>
              <input id="account-awards-name" required maxLength={40} value={awardsName} onChange={(e) => setAwardsName(e.target.value)} className={fieldClass()} />
            </div>
          </div>
          <p className="text-xs text-ink-warm-faint">
            Your yearly awards appear as &ldquo;The {awardsName.trim() || "…"}&rdquo; and &ldquo;{new Date().getFullYear()}{" "}
            {awardsName.trim() || "…"}&rdquo;, so a plural reads best.
          </p>
          <button
            type="submit"
            disabled={busy || !libraryName.trim() || !awardsName.trim() || (libraryName.trim() === names.libraryName && awardsName.trim() === names.awardsName)}
            className={saveButtonClass}
          >
            Save
          </button>
        </form>
        <StatusLine status={namesStatus} />
      </Section>

      <Section title="Email">
        <form onSubmit={saveEmail} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <label className={modalLabelClass()} htmlFor="account-email">Used to sign in (and for Google sign-in)</label>
            <input id="account-email" type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={fieldClass()} />
          </div>
          <button type="submit" disabled={busy || newEmail.trim() === email} className={saveButtonClass}>
            Change
          </button>
        </form>
        <StatusLine status={emailStatus} />
      </Section>

      <Section title="Password">
        <form onSubmit={savePassword} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={modalLabelClass()} htmlFor="account-password">New password</label>
              <input id="account-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={fieldClass()} />
            </div>
            <div>
              <label className={modalLabelClass()} htmlFor="account-confirm">Type it again</label>
              <input id="account-confirm" type="password" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={fieldClass()} />
            </div>
          </div>
          <button type="submit" disabled={busy || !password} className={saveButtonClass}>
            Change password
          </button>
        </form>
        <StatusLine status={passwordStatus} />
      </Section>

      <button
        type="button"
        onClick={signOut}
        className="rounded-full border border-gold px-5 py-2 text-sm text-ink-warm-muted transition hover:text-ink-warm"
      >
        Sign out
      </button>
    </div>
  );
}
