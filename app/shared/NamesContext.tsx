"use client";

import { createContext, useContext } from "react";

export type Names = { libraryName: string; awardsName: string };

// The signed-in reader's library and awards names (lib/names.ts), provided
// once by the root layout so any client component can show them.
const NamesContext = createContext<Names>({ libraryName: "My Library", awardsName: "Book Awards" });

export function NamesProvider({ names, children }: { names: Names; children: React.ReactNode }) {
  return <NamesContext.Provider value={names}>{children}</NamesContext.Provider>;
}

export function useNames(): Names {
  return useContext(NamesContext);
}
