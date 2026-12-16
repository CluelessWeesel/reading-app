"use client";

import { createContext, useContext, useState } from "react";
import { fraunces } from "../../shared/fonts";
import { coverGradient } from "../../shared/coverPalette";

// node_key -> photo URL for person/source roots, provided once by
// GatewayGraphView so every view (grid previews, focused, whole-tree,
// arrange) picks up a newly-set photo without threading a prop through each.
export const GatewayPhotosContext = createContext<{
  photos: Record<string, string>;
  setPhoto: (nodeKey: string, photoUrl: string | null) => void;
}>({ photos: {}, setPhoto: () => {} });

export function RootAvatar({ nodeKey, name }: { nodeKey: string; name: string }) {
  const photoUrl = useContext(GatewayPhotosContext).photos[nodeKey] ?? null;
  const [imageFailed, setImageFailed] = useState(false);

  // Give a newly-set URL a fresh chance to load (same pattern as Cover).
  const [trackedPhotoUrl, setTrackedPhotoUrl] = useState(photoUrl);
  if (photoUrl !== trackedPhotoUrl) {
    setTrackedPhotoUrl(photoUrl);
    setImageFailed(false);
  }

  const showImage = Boolean(photoUrl) && !imageFailed;

  return (
    <div
      className={`flex h-full w-full shrink-0 items-center justify-center overflow-hidden rounded-full shadow-sm ring-2 ring-gold-ink ${
        showImage ? "" : `bg-gradient-to-br ${coverGradient(name)}`
      }`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl!}
          alt={name}
          loading="lazy"
          decoding="async"
          // ArrangeTree drags roots with pointer events -- the browser's
          // native image drag would otherwise hijack the gesture.
          draggable={false}
          onError={() => setImageFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className={`${fraunces.className} font-semibold text-black/30 dark:text-white/30`}>{name.charAt(0)}</span>
      )}
    </div>
  );
}

// Hover label for a root node. Rendered by the caller as a sibling of the
// avatar's box, not inside RootAvatar, since that box clips its contents
// (overflow-hidden for the circle crop). The caller's node wrapper needs
// `group` (to reveal it) and `hover:z-20` (each node's translate transform
// makes its own stacking context, so later sibling nodes would otherwise
// paint over the bubble).
export function RootNameBubble({ name }: { name: string }) {
  return (
    <span className="pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-full border border-gold bg-surface-3 px-2.5 py-0.5 text-xs font-medium text-ink-warm opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
      {name}
    </span>
  );
}
