"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { fraunces } from "./shared/fonts";
import { useNames } from "./shared/NamesContext";
import { ThemeToggle } from "./shared/ThemeToggle";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/log", label: "Log" },
  { href: "/tbr", label: "TBR" },
  { href: "/library", label: "Library" },
  { href: "/authors", label: "Authors" },
  { href: "/rankings", label: "Rankings" },
  { href: "/stats", label: "Stats" },
  // Shown as the reader's own awards name (see labelFor below).
  { href: "/weesels", label: "Awards" },
  { href: "/stories", label: "Stories" },
  { href: "/den", label: "The Den" },
];

// The signed-out pages are full-screen cards with no nav.
const NO_NAV = new Set(["/login", "/signup", "/forgot-password", "/reset-password", "/request-access"]);

async function signOut() {
  await createSupabaseBrowserClient().auth.signOut();
  window.location.href = "/login";
}

function Dot({ count }: { count: number }) {
  return (
    <span
      title={`${count} recommendation${count === 1 ? "" : "s"} waiting`}
      className="ml-1 inline-block h-2 w-2 -translate-y-1.5 rounded-full bg-accent-coral"
    />
  );
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

// tbrBadge: recommendations waiting for you -- a dot on TBR (and on the
// hamburger, which hides it on small screens).
export function NavBar({ isAdmin, displayName, tbrBadge = 0 }: { isAdmin: boolean; displayName: string | null; tbrBadge?: number }) {
  const { libraryName, awardsName } = useNames();
  const labelFor = (link: (typeof LINKS)[number]) => (link.href === "/weesels" ? awardsName : link.label);
  const pathname = usePathname();
  // The menu remembers which page it was opened on rather than a plain
  // boolean, so navigating anywhere closes it without a setState-in-effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const menuOpen = openOn === pathname;
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenOn(null);
    }
    function onPointerDown(e: PointerEvent) {
      if (!navRef.current?.contains(e.target as Node)) setOpenOn(null);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [menuOpen]);

  if (NO_NAV.has(pathname)) return null;

  return (
    <nav
      ref={navRef}
      className="relative z-40 border-b border-gold bg-surface-2 px-4 py-3 backdrop-blur-sm transition-colors duration-300 sm:px-8"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-4">
        <Link href="/" className={`${fraunces.className} mr-2 min-w-0 max-w-[220px] truncate whitespace-nowrap text-lg font-semibold text-ink-warm no-underline hover:no-underline`}>
          {libraryName}
        </Link>
        {/* Ten links plus the title, Admin and your name need ~1100px on
            one row, so below xl they collapse into the hamburger menu.
            Labels never wrap -- a cramped row would rather truncate the
            library name than break onto two lines. */}
        <div className="hidden shrink-0 items-center gap-0.5 xl:flex">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`whitespace-nowrap rounded-full px-3 py-1 text-sm no-underline transition hover:no-underline ${
                isActive(pathname, link.href) ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:text-ink-warm"
              }`}
            >
              {labelFor(link)}
              {link.href === "/tbr" && tbrBadge > 0 && <Dot count={tbrBadge} />}
            </Link>
          ))}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {isAdmin && (
            <Link
              href="/admin"
              className={`hidden whitespace-nowrap rounded-full px-3 py-1 text-sm no-underline transition hover:no-underline xl:block ${
                isActive(pathname, "/admin") ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:text-ink-warm"
              }`}
            >
              Admin
            </Link>
          )}
          {displayName && (
            <Link
              href="/account"
              title="Your account"
              className={`hidden max-w-[140px] truncate rounded-full px-3 py-1 text-sm no-underline transition hover:no-underline xl:block ${
                isActive(pathname, "/account") ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:text-ink-warm"
              }`}
            >
              {displayName}
            </Link>
          )}
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setOpenOn(menuOpen ? null : pathname)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="nav-menu"
            className="relative rounded-full p-1.5 text-ink-warm-muted transition hover:bg-hover hover:text-ink-warm xl:hidden"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              {menuOpen ? <path d="M6 6L18 18M18 6L6 18" /> : <path d="M4 7H20M4 12H20M4 17H20" />}
            </svg>
            {tbrBadge > 0 && !menuOpen && <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-accent-coral" />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <div
          id="nav-menu"
          className="absolute inset-x-0 top-full border-b border-gold bg-surface-2 px-4 py-3 shadow-lg backdrop-blur-sm sm:px-8 xl:hidden"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-1 sm:grid-cols-3">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpenOn(null)}
                className={`rounded-full px-3 py-2 text-sm no-underline transition hover:no-underline ${
                  isActive(pathname, link.href) ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:bg-hover hover:text-ink-warm"
                }`}
              >
                {labelFor(link)}
              {link.href === "/tbr" && tbrBadge > 0 && <Dot count={tbrBadge} />}
              </Link>
            ))}
            {isAdmin && (
              <Link
                href="/admin"
                onClick={() => setOpenOn(null)}
                className={`rounded-full px-3 py-2 text-sm no-underline transition hover:no-underline ${
                  isActive(pathname, "/admin") ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:bg-hover hover:text-ink-warm"
                }`}
              >
                Admin
              </Link>
            )}
            <Link
              href="/account"
              onClick={() => setOpenOn(null)}
              className={`rounded-full px-3 py-2 text-sm no-underline transition hover:no-underline ${
                isActive(pathname, "/account") ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:bg-hover hover:text-ink-warm"
              }`}
            >
              Account
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="rounded-full px-3 py-2 text-left text-sm text-ink-warm-muted transition hover:bg-hover hover:text-ink-warm"
            >
              Sign out
            </button>
          </div>
        </div>
      )}
    </nav>
  );
}
