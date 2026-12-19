"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/den", label: "Activity" },
  { href: "/den/reading", label: "Reading now" },
  { href: "/den/compare", label: "Compare" },
  { href: "/den/recommendations", label: "Recommendations" },
  { href: "/den/people", label: "People" },
];

export function DenTabs() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap gap-1">
      {TABS.map((t) => {
        // "/den" itself is the Activity tab, so it only matches exactly.
        const active = t.href === "/den" ? pathname === "/den" : pathname === t.href || pathname.startsWith(`${t.href}/`);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`rounded-full px-3 py-1 text-sm no-underline transition hover:no-underline ${
              active ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:text-ink-warm"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
