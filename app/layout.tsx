import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { getCurrentUser } from "@/lib/auth";
import { pendingCount } from "@/lib/recommendations";
import { getNames } from "@/lib/names";
import { NavBar } from "./NavBar";
import { SITE_NAME } from "./shared/AuthShell";
import { NamesProvider } from "./shared/NamesContext";
import { AutoWordsProvider } from "./shared/AutoWordsContext";
import { pool } from "@/lib/db";
import { NavigationOverlay } from "./shared/NavigationOverlay";
import { ThemeScript } from "./shared/ThemeScript";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: SITE_NAME,
  description: "Your reading, ranked and remembered.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();
  const names = user ? await getNames(user) : { libraryName: SITE_NAME, awardsName: "Book Awards" };
  const tbrBadge = user ? await pendingCount(user.id) : 0;
  const autoWords = user ? (await pool.query<{ enabled: boolean }>(`select auto_words_on($1) as enabled`, [user.id])).rows[0].enabled : false;
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // ThemeScript sets data-theme on this element directly via the DOM,
      // before React hydrates, so the server-rendered markup never has it
      // -- that's an intentional, expected mismatch (the whole point is to
      // avoid a flash of the wrong theme), not a real bug for React to
      // "fix" by stripping the attribute back out during hydration.
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
      </head>
      <body className="bg-texture min-h-full flex flex-col">
        <NamesProvider names={names}>
          <NavBar isAdmin={user?.isAdmin ?? false} displayName={user?.displayName ?? null} tbrBadge={tbrBadge} />
          <AutoWordsProvider on={autoWords}>{children}</AutoWordsProvider>
          <NavigationOverlay />
        </NamesProvider>
      </body>
    </html>
  );
}
