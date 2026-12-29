"use client";

import { useEffect } from "react";

// Stops the page behind a pop-up form from scrolling while it's open, so
// scrolling or typing in the form never moves the page underneath.
export function useLockBodyScroll() {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
}
