"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { fraunces } from "../shared/fonts";
import { fieldClass, modalLabelClass } from "../shared/formControls";

export type InviteCodeRow = {
  code: string;
  note: string | null;
  max_uses: number | null;
  uses: number;
  active: boolean;
  expires_on: string | null;
  expired: boolean;
  created_on: string;
  used_by: { name: string; used_on: string }[];
};

export type AccessRequestRow = {
  id: number;
  name: string;
  email: string;
  note: string | null;
  status: "pending" | "approved" | "declined";
  invite_code: string | null;
  created_on: string;
};

function signupLink(code: string) {
  return `${window.location.origin}/signup?code=${encodeURIComponent(code)}`;
}

function CopyLinkButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(signupLink(code));
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="rounded-full border border-gold bg-surface-1 px-3 py-1 text-xs text-ink-warm-muted transition hover:text-ink-warm"
    >
      {copied ? "Copied!" : "Copy sign-up link"}
    </button>
  );
}

function codeStatus(c: InviteCodeRow): { label: string; live: boolean } {
  if (!c.active) return { label: "Switched off", live: false };
  if (c.expired) return { label: "Expired", live: false };
  if (c.max_uses != null && c.uses >= c.max_uses) return { label: "Used up", live: false };
  return { label: "Live", live: true };
}

export function AdminView({ codes, requests }: { codes: InviteCodeRow[]; requests: AccessRequestRow[] }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [expiresOn, setExpiresOn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(url: string, method: string, body: unknown) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      router.refresh();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function decide(id: number, status: "approved" | "declined") {
    const data = await send(`/api/admin/access-requests/${id}`, "PATCH", { status });
    if (data?.status === "approved" && !data.emailed) {
      setError("Approved, but the email didn't send -- use \"Copy sign-up link\" and send it yourself.");
    }
  }

  async function createCode(e: React.FormEvent) {
    e.preventDefault();
    const ok = await send("/api/admin/invite-codes", "POST", {
      note: note.trim() || null,
      max_uses: maxUses.trim() ? Number(maxUses) : null,
      expires_on: expiresOn || null,
    });
    if (ok) {
      setNote("");
      setMaxUses("1");
      setExpiresOn("");
    }
  }

  const pending = requests.filter((r) => r.status === "pending");
  const decided = requests.filter((r) => r.status !== "pending");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={`${fraunces.className} text-3xl font-semibold text-ink-warm sm:text-4xl`}>Admin</h1>
        <Link href="/admin/covers" className="rounded-full border border-gold bg-surface-1 px-3 py-1 text-sm text-ink-warm-muted no-underline hover:text-ink-warm hover:no-underline">
          Fill in books →
        </Link>
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <section className="surface-flat rounded-2xl p-5">
        <h2 className={`${fraunces.className} mb-3 text-xl font-semibold text-ink-warm`}>
          Access requests{pending.length > 0 ? ` (${pending.length} waiting)` : ""}
        </h2>
        {requests.length === 0 && <p className="text-sm text-ink-warm-faint">No requests yet.</p>}
        <div className="space-y-3">
          {[...pending, ...decided].map((r) => (
            <div key={r.id} className="rounded-xl border border-gold bg-surface-1 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-ink-warm">
                  <b>{r.name}</b> <span className="text-sm text-ink-warm-muted">· {r.email}</span>
                </p>
                <span className="text-xs text-ink-warm-faint">{r.created_on}</span>
              </div>
              {r.note && <p className="mt-1 whitespace-pre-line text-sm text-ink-warm-muted">{r.note}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {r.status === "pending" ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => decide(r.id, "approved")}
                      className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-on-accent disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => decide(r.id, "declined")}
                      className="rounded-full border border-gold px-4 py-1 text-xs text-ink-warm-muted disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-xs font-medium uppercase tracking-wide text-ink-warm-faint">{r.status}</span>
                    {r.invite_code && (
                      <>
                        <code className="text-xs text-ink-warm-muted">{r.invite_code}</code>
                        <CopyLinkButton code={r.invite_code} />
                        <span className="text-xs text-ink-warm-faint">-- emailed to {r.email}; copy it if it didn&apos;t arrive</span>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="surface-flat rounded-2xl p-5">
        <h2 className={`${fraunces.className} mb-3 text-xl font-semibold text-ink-warm`}>Invite codes</h2>
        <form onSubmit={createCode} className="mb-5 grid gap-3 sm:grid-cols-[1fr_110px_160px_auto] sm:items-end">
          <div>
            <label className={modalLabelClass()} htmlFor="code-note">Note (who it&apos;s for)</label>
            <input id="code-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="eg Mum" className={fieldClass()} />
          </div>
          <div>
            <label className={modalLabelClass()} htmlFor="code-uses">Uses</label>
            <input id="code-uses" type="number" min="1" step="1" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} placeholder="Unlimited" className={fieldClass()} />
          </div>
          <div>
            <label className={modalLabelClass()} htmlFor="code-expiry">Expires (optional)</label>
            <input id="code-expiry" type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} className={fieldClass()} />
          </div>
          <button type="submit" disabled={busy} className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-on-accent disabled:opacity-50">
            New code
          </button>
        </form>
        <div className="space-y-3">
          {codes.map((c) => {
            const status = codeStatus(c);
            return (
              <div key={c.code} className={`rounded-xl border border-gold bg-surface-1 p-4 ${status.live ? "" : "opacity-70"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="text-base font-semibold tracking-wider text-ink-warm">{c.code}</code>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                      status.live ? "bg-accent text-on-accent" : "bg-hover text-ink-warm-faint"
                    }`}
                  >
                    {status.label}
                  </span>
                  {c.note && <span className="text-sm text-ink-warm-muted">{c.note}</span>}
                  <span className="ml-auto text-xs text-ink-warm-faint">
                    {c.uses}/{c.max_uses ?? "∞"} used{c.expires_on ? ` · expires ${c.expires_on}` : ""}
                  </span>
                </div>
                {c.used_by.length > 0 && (
                  <p className="mt-1.5 text-xs text-ink-warm-muted">
                    Used by {c.used_by.map((u) => `${u.name} (${u.used_on})`).join(", ")}
                  </p>
                )}
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {status.live && <CopyLinkButton code={c.code} />}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => send(`/api/admin/invite-codes/${encodeURIComponent(c.code)}`, "PATCH", { active: !c.active })}
                    className="rounded-full border border-gold px-3 py-1 text-xs text-ink-warm-muted transition hover:text-ink-warm disabled:opacity-50"
                  >
                    {c.active ? "Switch off" : "Switch on"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
