"use client";

import Link from "next/link";
import { createContext, useContext } from "react";

// Set while rendering someone else's shared section (/u/<handle>/...).
// Components with editing affordances (cover pencils, edit buttons, drag
// handles, settings) check useReadOnly() and hide them. The API refuses
// writes to another account's data regardless, so this is about a clean
// view, not security. basePath ("/u/<handle>") keeps links between shared
// pages inside the shared view.
const ReadOnlyContext = createContext<{ readOnly: boolean; basePath: string }>({ readOnly: false, basePath: "" });

export function ReadOnlyProvider({ basePath, children }: { basePath: string; children: React.ReactNode }) {
  return <ReadOnlyContext.Provider value={{ readOnly: true, basePath }}>{children}</ReadOnlyContext.Provider>;
}

export function useReadOnly(): boolean {
  return useContext(ReadOnlyContext).readOnly;
}

// A link into the owner's own pages (a book dossier, an author page) --
// those aren't shared, so for a viewer it renders as plain text instead.
// `bare` is for links wrapped around SVG chart marks, where a <span> would
// hide the mark -- read-only, the children render with no wrapper at all.
export function OwnerLink({
  href,
  className,
  bare = false,
  children,
}: {
  href: string | undefined;
  className?: string;
  bare?: boolean;
  children: React.ReactNode;
}) {
  const { readOnly } = useContext(ReadOnlyContext);
  if (readOnly || !href) return bare ? <>{children}</> : <span className={className?.replace(/hover:underline/g, "")}>{children}</span>;
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

// A link between pages of a shared section (e.g. the awards overview to a
// year's page): "/weesels/2025" for the owner, "/u/<handle>/weesels/2025"
// for a viewer.
export function SectionLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const { basePath } = useContext(ReadOnlyContext);
  return (
    <Link href={`${basePath}${href}`} className={className}>
      {children}
    </Link>
  );
}

// A link to a book's page. Your own books link to their full page; in
// someone's shared view, a book links to its read-only page only when its
// review is shared (that's what the page is for) -- otherwise plain text.
export function BookLink({
  bookId,
  reviewShared,
  className,
  children,
}: {
  bookId: number;
  reviewShared: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const { readOnly, basePath } = useContext(ReadOnlyContext);
  if (!readOnly) return <OwnerLink href={`/books/${bookId}`} className={className}>{children}</OwnerLink>;
  if (!reviewShared) return <OwnerLink href={undefined} className={className}>{children}</OwnerLink>;
  return (
    <Link href={`${basePath}/books/${bookId}`} className={className}>
      {children}
    </Link>
  );
}
