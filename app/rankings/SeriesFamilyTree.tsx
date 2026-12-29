"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { fraunces } from "../shared/fonts";
import { useReadOnly } from "../shared/ReadOnlyContext";
import type { SeriesTreeData, SeriesTreeLink } from "./types";

const selectClass =
  "min-w-0 rounded-lg border border-gold bg-surface-1 px-2 py-1 text-xs text-ink-warm outline-none focus:ring-2 focus:ring-accent/40";

async function post(url: string, body: Record<string, unknown>): Promise<string | null> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(
    () => null
  );
  if (res?.ok) return null;
  const data = await res?.json().catch(() => ({}));
  return (data as { error?: string } | undefined)?.error ?? "Couldn't save that.";
}

// The shared series family tree (which series sits under which -- what
// decides Main vs Sub), for the families this reader has books in. Anyone
// can move or add a link; a locked one (🔒) only the admin can change.
export function SeriesFamilyTree({ data, canLock }: { data: SeriesTreeData; canLock: boolean }) {
  const readOnly = useReadOnly();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newChild, setNewChild] = useState("");
  const [newParent, setNewParent] = useState("");

  const { roots, childrenOf } = useMemo(() => {
    const childrenOf = new Map<string, SeriesTreeLink[]>();
    for (const l of data.links) childrenOf.set(l.parent, [...(childrenOf.get(l.parent) ?? []), l]);
    const children = new Set(data.links.map((l) => l.series));
    const roots = [...new Set(data.links.map((l) => l.parent))].filter((p) => !children.has(p)).sort((a, b) => a.localeCompare(b));
    return { roots, childrenOf };
  }, [data.links]);

  async function run(key: string, url: string, body: Record<string, unknown>): Promise<boolean> {
    setBusy(key);
    setError(null);
    const err = await post(url, body);
    setBusy(null);
    if (err) {
      setError(err);
      return false;
    }
    router.refresh();
    return true;
  }

  function renderChildren(parent: string, depth: number): React.ReactNode {
    const kids = (childrenOf.get(parent) ?? []).sort((a, b) => a.series.localeCompare(b.series));
    return kids.map((link) => {
      const editable = !readOnly && (!link.locked || canLock);
      return (
        <li key={link.series}>
          <div className="flex flex-wrap items-center gap-2 py-1" style={{ paddingLeft: depth * 16 }}>
            <span className="text-ink-warm-faint">└</span>
            <span className="text-sm text-ink-warm">{link.series}</span>
            {link.locked && (
              <span className="text-xs text-ink-warm-faint" title="Locked -- only the admin can change this">
                🔒
              </span>
            )}
            {editable && (
              <span className="ml-auto flex items-center gap-2">
                <label className="flex items-center gap-1 text-xs text-ink-warm-faint">
                  under
                  <select
                    className={selectClass}
                    value={link.parent}
                    disabled={busy === link.series}
                    onChange={(e) => run(link.series, "/api/series-tree", { series: link.series, parent: e.target.value })}
                  >
                    {data.options
                      .filter((o) => o !== link.series)
                      .map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={busy === link.series}
                  onClick={() => run(link.series, "/api/series-tree", { series: link.series, parent: null })}
                  className="text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm disabled:opacity-40"
                >
                  Make top-level
                </button>
                {canLock && (
                  <button
                    type="button"
                    disabled={busy === link.series}
                    onClick={() => run(link.series, "/api/series-tree/lock", { series: link.series, locked: !link.locked })}
                    className="rounded-full border border-gold px-2 py-0.5 text-xs text-ink-warm-muted hover:bg-hover disabled:opacity-40"
                  >
                    {link.locked ? "Unlock" : "Lock"}
                  </button>
                )}
              </span>
            )}
          </div>
          <ul>{renderChildren(link.series, depth + 1)}</ul>
        </li>
      );
    });
  }

  return (
    <section className="mt-6 rounded-xl border border-gold bg-surface-1 p-4">
      <h3 className={`${fraunces.className} text-sm font-semibold text-ink-warm`}>Family tree</h3>
      <p className="mb-3 text-xs text-ink-warm-faint">
        Which series sit under which -- top series go in Main, the ones under them in Sub. Shared with everyone who reads
        them; 🔒 links can only be changed by the admin.
      </p>
      {error && <p className="mb-2 text-xs text-red-600 dark:text-red-400">{error}</p>}

      {roots.length === 0 ? (
        <p className="text-sm text-ink-warm-faint">None of your series sit under another yet.</p>
      ) : (
        <ul className="space-y-2">
          {roots.map((root) => (
            <li key={root}>
              <p className={`${fraunces.className} text-sm font-semibold text-ink-warm`}>{root}</p>
              <ul>{renderChildren(root, 1)}</ul>
            </li>
          ))}
        </ul>
      )}

      {!readOnly && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gold pt-3 text-xs text-ink-warm-faint">
          Put
          <select className={selectClass} value={newChild} onChange={(e) => setNewChild(e.target.value)}>
            <option value="">a series…</option>
            {data.options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          under
          <input
            className={selectClass}
            list="series-tree-parents"
            placeholder="its parent series"
            value={newParent}
            onChange={(e) => setNewParent(e.target.value)}
          />
          <datalist id="series-tree-parents">
            {data.options.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
          <button
            type="button"
            disabled={!newChild || !newParent.trim() || busy === "new"}
            onClick={async () => {
              if (await run("new", "/api/series-tree", { series: newChild, parent: newParent.trim() })) {
                setNewChild("");
                setNewParent("");
              }
            }}
            className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-on-accent disabled:opacity-40"
          >
            Add
          </button>
        </div>
      )}
    </section>
  );
}
