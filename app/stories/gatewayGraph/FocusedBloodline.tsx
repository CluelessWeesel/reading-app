"use client";

import { useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BloodlineTree } from "./BloodlineTree";
import { nodeLabel, type Bloodline, type GraphNode } from "./math";
import { GatewayPhotosContext } from "./RootAvatar";

type Mode = "explore" | "trace";

// Pasting a page link (a search result, a Facebook profile) instead of the
// image itself is the easy mistake here, and once saved it just silently
// falls back to the initial -- so try loading it as an image before saving.
function loadsAsImage(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

function pathToRoot(bloodline: Bloodline, leafKey: string): string[] {
  const byKey = new Map(bloodline.nodes.map((n) => [n.node.key, n]));
  const path: string[] = [];
  let cur: string | undefined = leafKey;
  while (cur) {
    path.push(cur);
    cur = byKey.get(cur)?.parentKey ?? undefined;
  }
  return path;
}

export function FocusedBloodline({ bloodline, onBack }: { bloodline: Bloodline; onBack: () => void }) {
  const [mode, setMode] = useState<Mode>("explore");
  const [selectedLeafKey, setSelectedLeafKey] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const byKey = useMemo(() => new Map(bloodline.nodes.map((n) => [n.node.key, n.node])), [bloodline]);

  const router = useRouter();
  const { photos, setPhoto } = useContext(GatewayPhotosContext);
  const root = byKey.get(bloodline.rootKey);
  // Only person/source roots get a photo -- a book root already has its cover.
  const photoRoot = root && root.kind !== "book" ? root : null;

  async function handleEditPhoto() {
    if (!photoRoot) return;
    const previous = photos[photoRoot.key] ?? null;
    const input = window.prompt(`Paste a photo URL for ${photoRoot.name} (leave blank to clear):`, previous ?? "");
    if (input === null) return; // cancelled

    const next = input.trim() || null;
    if (next && !(await loadsAsImage(next))) {
      window.alert(
        "That link doesn't load as an image -- it's probably a web page rather than the picture itself. Right-click the photo (or long-press on a phone) and choose \"Copy Image Address\", then paste that."
      );
      return;
    }
    setPhoto(photoRoot.key, next); // optimistic
    try {
      const res = await fetch("/api/gateway-graph/node-photo", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ node_key: photoRoot.key, photo_url: next }),
      });
      if (!res.ok) throw new Error("Request failed");
      // Keeps the page's server props current, so a remount (leaving the
      // graph tab and coming back) doesn't redraw the stale photo set.
      router.refresh();
    } catch {
      setPhoto(photoRoot.key, previous); // revert
      window.alert("Couldn't save that photo URL -- please try again.");
    }
  }

  const tracePath = selectedLeafKey ? pathToRoot(bloodline, selectedLeafKey) : null;
  const dimKeys = mode === "trace" && tracePath ? new Set(tracePath) : null;

  function handleSelectNode(node: GraphNode) {
    setSelectedLeafKey(node.key);
  }

  function changeMode(next: Mode) {
    setMode(next);
    if (next === "explore") setSelectedLeafKey(null);
  }

  function handleBack() {
    setFullscreen(false);
    onBack();
  }

  // Canvas height scales with generation count -- an even row per level,
  // so a chain of N books is always just as legible regardless of how the
  // actual read dates happened to fall.
  const height = Math.max(240, (bloodline.depth + 1) * 110);

  // Width scales with how many branch-tips this bloodline actually has --
  // fitting every leaf into whatever column width happened to be available
  // is what made wide, bushy bloodlines look cramped. Wrapped in its own
  // horizontally scrollable box below rather than shrinking to fit.
  const width = Math.max(320, bloodline.leafCount * 85);

  const canvas = (
    <div className="relative mx-auto" style={{ width, height, minWidth: "100%" }}>
      <BloodlineTree
        bloodline={bloodline}
        variant="focused"
        mode={mode}
        dimKeys={dimKeys}
        selectedKey={selectedLeafKey}
        onSelectNode={handleSelectNode}
      />
    </div>
  );

  const caption = (
    <p className="mt-2.5 text-center text-sm italic leading-relaxed text-ink-warm-muted" style={{ fontFamily: "Georgia, serif" }}>
      {mode === "trace" &&
        (tracePath
          ? tracePath.map((k) => nodeLabel(byKey.get(k)!)).join(" ← ")
          : "Pick a book to trace its chain back to where it started.")}
    </p>
  );

  const headerRow = (
    <div className="mb-3 flex items-center justify-between">
      <button
        type="button"
        onClick={handleBack}
        className="text-sm text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
      >
        ← All bloodlines
      </button>
      <div className="flex flex-wrap justify-end gap-1.5">
        {photoRoot && (
          <button
            type="button"
            onClick={handleEditPhoto}
            className="rounded-full border border-gold bg-surface-1 px-3 py-1 text-xs text-ink-warm-muted transition hover:bg-surface-2 hover:text-ink-warm"
          >
            {photos[photoRoot.key] ? "✎ Photo" : "+ Photo"}
          </button>
        )}
        <button
          type="button"
          onClick={() => changeMode("explore")}
          className={`rounded-full border px-3 py-1 text-xs transition ${
            mode === "explore" ? "border-transparent bg-accent text-on-accent" : "border-gold bg-surface-1 text-ink-warm-muted"
          }`}
        >
          Explore
        </button>
        <button
          type="button"
          onClick={() => changeMode("trace")}
          className={`rounded-full border px-3 py-1 text-xs transition ${
            mode === "trace" ? "border-transparent bg-accent text-on-accent" : "border-gold bg-surface-1 text-ink-warm-muted"
          }`}
        >
          Trace to origin
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          className="rounded-full border border-gold bg-surface-1 px-3 py-1 text-xs text-ink-warm-muted transition hover:bg-surface-2 hover:text-ink-warm"
        >
          {fullscreen ? "✕ Exit fullscreen" : "⛶ Expand"}
        </button>
      </div>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-paper px-4 py-4 sm:px-8 sm:py-6">
        {headerRow}
        <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-gold bg-surface-2 px-5 py-5">{canvas}</div>
        {caption}
      </div>
    );
  }

  return (
    <div>
      {headerRow}
      {/* Bounded height + overflow-auto on BOTH axes, not "let the page grow
          tall and only constrain x" -- tried that (overflow-x-auto with
          overflow-y-hidden/-clip) and it created a dead zone where the
          mouse wheel just did nothing while hovered over the canvas
          (confirmed by hand: overflow-clip fell back to hidden in this
          browser, same bug). A genuinely bounded scroll box has no such
          ambiguity -- wheel input over it always scrolls it, in whichever
          direction there's room, same as any normal scrollable panel. */}
      <div className="max-h-[70vh] overflow-auto rounded-xl border border-gold bg-surface-2 px-5 py-5">{canvas}</div>
      {caption}
    </div>
  );
}
