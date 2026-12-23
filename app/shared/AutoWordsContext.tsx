"use client";

import { createContext, useContext, useRef } from "react";

// Whether the signed-in reader has word counts estimated from pages
// (app_settings 'auto_words', see migration 0048), provided once by the root
// layout. The DB trigger fills any blank word count on save; this lets the
// forms show the estimate live as pages are typed.
const AutoWordsContext = createContext(false);

export function AutoWordsProvider({ on, children }: { on: boolean; children: React.ReactNode }) {
  return <AutoWordsContext.Provider value={on}>{children}</AutoWordsContext.Provider>;
}

export function useAutoWords(): boolean {
  return useContext(AutoWordsContext);
}

export function estimateWords(pages: number): number {
  return pages * (300 + Math.floor(Math.random() * 31));
}

// For a form with a pages field and a words field: with auto words on,
// typing pages fills words -- until the reader types a word count of their
// own, or if the book already had one.
export function useAutoWordCount(initialWords: string, setWords: (v: string) => void) {
  const on = useContext(AutoWordsContext);
  const following = useRef(!initialWords.trim());
  return {
    on,
    pagesChanged(pages: string) {
      if (!on || !following.current) return;
      const n = Number(pages);
      setWords(pages.trim() && Number.isInteger(n) && n > 0 ? String(estimateWords(n)) : "");
    },
    wordsChanged() {
      following.current = false;
    },
    // The form switched to another book: follow pages again if it has no words.
    reset(words: string) {
      following.current = !words.trim();
    },
  };
}
