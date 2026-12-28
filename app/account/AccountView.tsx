"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Names } from "../shared/NamesContext";
import { useAutoWords } from "../shared/AutoWordsContext";
import { VIEW_PAGES, viewSettingKey, type DefaultViews, type ViewChoice, type ViewPage } from "../shared/defaultViews";

// Labels for lib/sharing.ts's SHAREABLE_SECTIONS, in display order.
const SECTION_LABELS: { key: string; label: string }[] = [
  { key: "library", label: "Library" },
  { key: "rankings", label: "Rankings" },
  { key: "weesels", label: "Awards" },
  { key: "stats", label: "Stats" },
  { key: "tbr", label: "TBR" },
  { key: "tiers", label: "Tiers" },
  { key: "stories", label: "Stories" },
];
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

export function AccountView({
  displayName,
  email,
  names,
  handle: initialHandle,
  sharedSections,
  isAdmin,
  defaultViews,
}: {
  displayName: string;
  email: string;
  names: Names;
  handle: string;
  sharedSections: string[];
  isAdmin: boolean;
  defaultViews: DefaultViews;
}) {
  const router = useRouter();
  const [handle, setHandle] = useState(initialHandle);
  const [shared, setShared] = useState(() => new Set(sharedSections));
  const [sharingStatus, setSharingStatus] = useState<Status>(null);
  const [deleteText, setDeleteText] = useState("");
  const [deleteStatus, setDeleteStatus] = useState<Status>(null);
  const [libraryName, setLibraryName] = useState(names.libraryName);
  const [awardsName, setAwardsName] = useState(names.awardsName);
  const [namesStatus, setNamesStatus] = useState<Status>(null);
  const [autoWords, setAutoWords] = useState(useAutoWords());
  const [wordsStatus, setWordsStatus] = useState<Status>(null);
  const [views, setViews] = useState(defaultViews);
  const [viewsStatus, setViewsStatus] = useState<Status>(null);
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

  async function saveAutoWords(on: boolean) {
    setAutoWords(on);
    setWordsStatus(null);
    const res = await fetch("/api/app-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "auto_words", value: String(on) }),
    }).catch(() => null);
    if (!res?.ok) {
      setAutoWords(!on);
      return setWordsStatus({ kind: "error", message: "Couldn't save that." });
    }
    setWordsStatus({ kind: "ok", message: "Saved." });
    // The book forms read this from the layout.
    router.refresh();
  }

  async function saveDefaultView(page: ViewPage, view: ViewChoice) {
    const before = views[page];
    setViews((v) => ({ ...v, [page]: view }));
    setViewsStatus(null);
    const res = await fetch("/api/app-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: viewSettingKey(page), value: view }),
    }).catch(() => null);
    if (!res?.ok) {
      setViews((v) => ({ ...v, [page]: before }));
      return setViewsStatus({ kind: "error", message: "Couldn't save that." });
    }
    setViewsStatus({ kind: "ok", message: "Saved." });
  }

  async function saveHandle(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSharingStatus(null);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle: handle.trim().toLowerCase() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Couldn't save your handle.");
      setHandle(handle.trim().toLowerCase());
      setSharingStatus({ kind: "ok", message: "Handle saved." });
      router.refresh();
    } catch (err) {
      setSharingStatus({ kind: "error", message: err instanceof Error ? err.message : "Couldn't save your handle." });
    } finally {
      setBusy(false);
    }
  }

  async function toggleSection(section: string, visible: boolean) {
    const previous = new Set(shared);
    const next = new Set(shared);
    if (visible) next.add(section);
    else next.delete(section);
    setShared(next); // optimistic
    setSharingStatus(null);
    const res = await fetch("/api/account/sharing", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section, visible }),
    });
    if (!res.ok) {
      setShared(previous);
      setSharingStatus({ kind: "error", message: "Couldn't change that -- try again." });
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

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (deleteText !== "DELETE") return;
    if (!window.confirm("Delete your account and everything in it? This can't be undone.")) return;
    setBusy(true);
    setDeleteStatus(null);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: deleteText }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Couldn't delete the account.");
      await createSupabaseBrowserClient().auth.signOut().catch(() => {});
      window.location.href = "/login";
    } catch (err) {
      setDeleteStatus({ kind: "error", message: err instanceof Error ? err.message : "Couldn't delete the account." });
      setBusy(false);
    }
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

      <Section title="Word counts">
        <label className="flex items-start gap-2 text-sm text-ink-warm">
          <input type="checkbox" className="mt-1" checked={autoWords} onChange={(e) => saveAutoWords(e.target.checked)} />
          <span>
            Estimate word counts from pages
            <span className="block text-xs text-ink-warm-faint">
              When you enter a book&apos;s pages, its word count fills in at 300–330 words a page. You can still type a real count over it.
            </span>
          </span>
        </label>
        <StatusLine status={wordsStatus} />
      </Section>

      <Section title="Default views">
        <p className="text-sm text-ink-warm-muted">
          How each page opens. Cards show covers and photos; List fits more on screen. You can still switch on the page itself.
        </p>
        <div className="space-y-2">
          {VIEW_PAGES.map(({ page, label }) => (
            <div key={page} className="flex items-center justify-between gap-4">
              <span className="text-sm text-ink-warm">{label}</span>
              <div className="flex gap-1 rounded-full border border-gold bg-surface-1 p-1 shadow-sm">
                {(["card", "list"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => saveDefaultView(page, v)}
                    aria-pressed={views[page] === v}
                    className={`rounded-full px-3 py-1 text-sm transition ${
                      views[page] === v ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:text-ink-warm"
                    }`}
                  >
                    {v === "card" ? "Cards" : "List"}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <StatusLine status={viewsStatus} />
      </Section>

      <Section title="Sharing">
        <p className="text-sm text-ink-warm-muted">
          Everyone else with an account can see the sections you switch on -- read-only, they can&apos;t change anything. Your
          daily log is never shared. See the <a href="/privacy" className="underline decoration-dotted underline-offset-4">privacy page</a>.
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SECTION_LABELS.map(({ key, label }) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-gold bg-surface-1 px-3 py-2 text-sm text-ink-warm"
            >
              <input type="checkbox" checked={shared.has(key)} onChange={(e) => toggleSection(key, e.target.checked)} />
              {key === "weesels" ? names.awardsName : label}
            </label>
          ))}
        </div>
        <form onSubmit={saveHandle} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <label className={modalLabelClass()} htmlFor="account-handle">Your handle (your page is /u/{handle.trim().toLowerCase() || "…"})</label>
            <input id="account-handle" required maxLength={30} value={handle} onChange={(e) => setHandle(e.target.value)} className={fieldClass()} />
          </div>
          <button type="submit" disabled={busy || !handle.trim() || handle.trim().toLowerCase() === initialHandle} className={saveButtonClass}>
            Save
          </button>
        </form>
        <StatusLine status={sharingStatus} />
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

      <Section title="Delete account">
        {isAdmin ? (
          <p className="text-sm text-ink-warm-muted">Admin accounts can&apos;t be deleted from here.</p>
        ) : (
          <form onSubmit={deleteAccount} className="space-y-3">
            <p className="text-sm text-ink-warm-muted">
              Permanently deletes your account and everything in it -- books, logs, rankings, awards, stories, all of it.
              There&apos;s no undo. Type <b className="text-ink-warm">DELETE</b> to confirm.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <input
                aria-label="Type DELETE to confirm"
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                className={`${fieldClass()} max-w-[160px] font-mono`}
              />
              <button
                type="submit"
                disabled={busy || deleteText !== "DELETE"}
                className="rounded-full bg-red-700 px-5 py-1.5 text-sm font-semibold text-white shadow-sm transition disabled:opacity-40"
              >
                Delete my account
              </button>
            </div>
          </form>
        )}
        <StatusLine status={deleteStatus} />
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
