import { fraunces } from "./fonts";

// The site's own name -- shown where no one is signed in (sign-in pages,
// browser tab). Each reader's library has its own name (lib/names.ts).
export const SITE_NAME = "LibriDen";

// Centered card shared by the signed-out pages (login, signup, password
// reset) -- same look the old passcode screen had.
export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-gold bg-surface-2 p-6 shadow-sm backdrop-blur-sm sm:p-8">
        <p className={`${fraunces.className} mb-1 text-center text-sm font-semibold text-ink-warm-faint`}>{SITE_NAME}</p>
        <h1 className={`${fraunces.className} mb-6 text-center text-2xl font-semibold text-ink-warm`}>{title}</h1>
        {children}
      </div>
      <a href="/privacy" className="mt-4 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm">
        Privacy
      </a>
    </div>
  );
}

export function authInputClass() {
  return "w-full rounded-lg border border-gold bg-surface-1 px-3 py-2.5 text-base text-ink-warm shadow-sm outline-none transition focus:ring-2 focus:ring-accent/40";
}

export function authButtonClass() {
  return "w-full rounded-full bg-accent px-6 py-3 text-base font-semibold text-on-accent shadow-sm transition disabled:opacity-50";
}

export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="text-sm text-red-600 dark:text-red-400">{message}</p>;
}
