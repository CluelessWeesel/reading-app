"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CoverThumb } from "../../shared/CoverThumb";
import { fraunces } from "../../shared/fonts";
import { fieldClass, modalLabelClass } from "../../shared/formControls";
import type { MasterCoverRow, MissingCoverGroup } from "@/lib/masterCovers";

const MISSING_SHOWN = 40;
const MASTERS_SHOWN = 30;

const buttonClass =
  "shrink-0 rounded-full border border-gold bg-surface-1 px-3 py-1 text-xs text-ink-warm-muted transition hover:text-ink-warm disabled:opacity-50";
const primaryClass = "shrink-0 rounded-full bg-accent px-3 py-1 text-xs text-on-accent transition hover:opacity-90 disabled:opacity-50";

function looksLikeUrl(s: string) {
  return /^https?:\/\/\S+$/.test(s.trim());
}

// One cover-link field with a live thumbnail preview and a Save button.
function CoverInput({
  title,
  initial = "",
  saveLabel = "Set master",
  busy,
  onSave,
}: {
  title: string;
  initial?: string;
  saveLabel?: string;
  busy: boolean;
  onSave: (url: string) => void;
}) {
  const [url, setUrl] = useState(initial);
  const valid = looksLikeUrl(url);
  return (
    <div className="flex items-center gap-2">
      <CoverThumb title={title} coverUrl={valid ? url.trim() : null} className="aspect-[2/3] w-7" />
      <input
        type="url"
        placeholder="Paste a cover image link"
        className={`${fieldClass()} min-w-0 flex-1`}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
      />
      <button type="button" disabled={busy || !valid} onClick={() => onSave(url.trim())} className={primaryClass}>
        {saveLabel}
      </button>
    </div>
  );
}

export function CoversView({
  missing,
  withoutAuthor,
  masters,
}: {
  missing: MissingCoverGroup[];
  withoutAuthor: number;
  masters: MasterCoverRow[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAllMissing, setShowAllMissing] = useState(false);
  const [query, setQuery] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  // Bumped after a save so the add form's link field starts empty again.
  const [addFormKey, setAddFormKey] = useState(0);

  async function send(url: string, method: string, body?: unknown) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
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

  async function setMaster(title: string, author: string, coverUrl: string) {
    const data = await send("/api/admin/covers", "POST", { title, author, cover_url: coverUrl });
    if (data) {
      setEditingKey(null);
      setMessage(`Master set for ${title}${data.filled ? ` -- filled ${data.filled} empty cover${data.filled === 1 ? "" : "s"}` : ""}.`);
    }
    return data;
  }

  const fillable = missing.filter((g) => g.suggestion);
  const copies = missing.reduce((s, g) => s + g.copies, 0);
  const shownMissing = showAllMissing ? missing : missing.slice(0, MISSING_SHOWN);

  const q = query.trim().toLowerCase();
  const matchingMasters = useMemo(
    () => (q ? masters.filter((m) => m.title.toLowerCase().includes(q) || m.author.toLowerCase().includes(q)) : masters),
    [masters, q]
  );

  return (
    <div>
      <div className="mb-4 text-sm">
        <Link href="/admin" className="text-ink-warm-faint hover:text-ink-warm hover:underline">
          ← Admin
        </Link>
      </div>
      <h1 className={`${fraunces.className} text-3xl font-semibold text-ink-warm sm:text-4xl`}>Covers</h1>
      <p className="mb-6 mt-1 text-sm text-ink-warm-faint">
        A master cover is the default for a book on every account. It only ever fills empty covers -- anyone&apos;s own choice
        stays -- and books added later start with it.
      </p>

      {(message || error) && (
        <p className={`mb-4 rounded-xl border p-3 text-sm ${error ? "border-accent-coral text-accent-coral" : "border-gold bg-surface-1 text-ink-warm"}`}>
          {error ?? message}
        </p>
      )}

      {/* ---------- Missing ---------- */}
      <section className="surface-flat mb-8 rounded-xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className={`${fraunces.className} text-xl font-semibold text-ink-warm`}>Missing covers</h2>
            <p className="text-xs text-ink-warm-faint">
              {missing.length === 0
                ? "Every book with an author has a cover."
                : `${missing.length} book${missing.length === 1 ? "" : "s"} (${copies} cop${copies === 1 ? "y" : "ies"} across accounts) with no cover.`}
              {withoutAuthor > 0 && ` ${withoutAuthor} more have no author, so can't be matched.`}
            </p>
          </div>
          {fillable.length > 0 && (
            <button
              type="button"
              disabled={busy}
              className={primaryClass}
              onClick={async () => {
                const data = await send("/api/admin/covers/fill", "POST");
                if (data) setMessage(`Filled ${data.filled} empty cover${data.filled === 1 ? "" : "s"} from masters and other accounts.`);
              }}
            >
              Fill the {fillable.length} that already have a cover somewhere
            </button>
          )}
        </div>

        <ul className="divide-y divide-gold">
          {shownMissing.map((g) => (
            <li key={g.key} className="py-3">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink-warm">{g.title}</p>
                  <p className="truncate text-xs text-ink-warm-faint">
                    {g.author} · missing for {g.readers.join(", ")}
                    {g.copies > g.readers.length && ` (${g.copies} copies)`}
                  </p>
                </div>
                {g.suggestion && (
                  <button type="button" disabled={busy} onClick={() => setMaster(g.title, g.author, g.suggestion!)} className={`${buttonClass} flex items-center gap-2`}>
                    <CoverThumb title={g.title} coverUrl={g.suggestion} className="aspect-[2/3] w-5" />
                    Use this one
                  </button>
                )}
              </div>
              <CoverInput title={g.title} busy={busy} onSave={(url) => setMaster(g.title, g.author, url)} />
            </li>
          ))}
        </ul>
        {missing.length > MISSING_SHOWN && (
          <button type="button" onClick={() => setShowAllMissing(!showAllMissing)} className="mt-2 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm">
            {showAllMissing ? "Show fewer" : `Show all ${missing.length}`}
          </button>
        )}
      </section>

      {/* ---------- Add ---------- */}
      <section className="surface-flat mb-8 rounded-xl p-4">
        <h2 className={`${fraunces.className} text-xl font-semibold text-ink-warm`}>Add a master</h2>
        <p className="mb-3 text-xs text-ink-warm-faint">For a book nobody has yet -- it&apos;ll be ready when someone adds it.</p>
        <div className="mb-2 grid gap-2 sm:grid-cols-2">
          <div>
            <label className={modalLabelClass()} htmlFor="new-title">
              Title
            </label>
            <input id="new-title" className={fieldClass()} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
          </div>
          <div>
            <label className={modalLabelClass()} htmlFor="new-author">
              Author
            </label>
            <input id="new-author" className={fieldClass()} value={newAuthor} onChange={(e) => setNewAuthor(e.target.value)} />
          </div>
        </div>
        <CoverInput
          key={addFormKey}
          title={newTitle || "?"}
          busy={busy || !newTitle.trim() || !newAuthor.trim()}
          onSave={async (url) => {
            if (await setMaster(newTitle.trim(), newAuthor.trim(), url)) {
              setNewTitle("");
              setNewAuthor("");
              setAddFormKey((k) => k + 1);
            }
          }}
        />
      </section>

      {/* ---------- Masters ---------- */}
      <section className="surface-flat rounded-xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className={`${fraunces.className} text-xl font-semibold text-ink-warm`}>Master covers</h2>
            <p className="text-xs text-ink-warm-faint">{masters.length} books. Changing one doesn&apos;t touch covers already filled.</p>
          </div>
          <input
            type="search"
            placeholder="Search title or author"
            className={`${fieldClass()} max-w-xs`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <ul className="divide-y divide-gold">
          {matchingMasters.slice(0, MASTERS_SHOWN).map((m) => (
            <li key={m.key} className="py-2.5">
              <div className="flex items-center gap-3">
                <CoverThumb title={m.title} coverUrl={m.coverUrl} className="aspect-[2/3] w-9 shadow-sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink-warm">{m.title}</p>
                  <p className="truncate text-xs text-ink-warm-faint">{m.author}</p>
                </div>
                <button type="button" className={buttonClass} onClick={() => setEditingKey(editingKey === m.key ? null : m.key)}>
                  {editingKey === m.key ? "Cancel" : "Change"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className={buttonClass}
                  onClick={async () => {
                    if (!window.confirm(`Remove the master cover for "${m.title}"? Covers already filled from it stay.`)) return;
                    if (await send("/api/admin/covers", "DELETE", { key: m.key })) setMessage(`Removed the master for ${m.title}.`);
                  }}
                >
                  Remove
                </button>
              </div>
              {editingKey === m.key && (
                <div className="mt-2">
                  <CoverInput title={m.title} saveLabel="Save" busy={busy} onSave={(url) => setMaster(m.title, m.author, url)} />
                </div>
              )}
            </li>
          ))}
        </ul>
        {matchingMasters.length > MASTERS_SHOWN && (
          <p className="mt-2 text-xs text-ink-warm-faint">
            Showing {MASTERS_SHOWN} of {matchingMasters.length} -- search to narrow it down.
          </p>
        )}
        {matchingMasters.length === 0 && <p className="py-4 text-center text-sm text-ink-warm-faint">No masters match.</p>}
      </section>
    </div>
  );
}
