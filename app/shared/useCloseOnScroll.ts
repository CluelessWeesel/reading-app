"use client";

import { useEffect } from "react";

// Closes an open dropdown (the phone Filters panels) once the page scrolls
// a little -- not on the first pixel, so a nudge while tapping doesn't.
export function useCloseOnScroll(open: boolean, setOpen: (open: boolean) => void, threshold = 40) {
  useEffect(() => {
    if (!open) return;
    const start = window.scrollY;
    function onScroll() {
      if (Math.abs(window.scrollY - start) > threshold) setOpen(false);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [open, setOpen, threshold]);
}
