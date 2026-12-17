"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function ProfileTabs({ handle, tabs }: { handle: string; tabs: { key: string; label: string }[] }) {
  const pathname = usePathname();
  if (tabs.length === 0) return null;
  return (
    <nav className="flex flex-wrap gap-1 sm:ml-auto">
      {tabs.map((t) => {
        const href = `/u/${handle}/${t.key}`;
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={t.key}
            href={href}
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
