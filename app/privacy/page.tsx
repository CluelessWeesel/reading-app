import Link from "next/link";
import { fraunces } from "../shared/fonts";
import { SITE_NAME } from "../shared/AuthShell";

export const metadata = { title: `Privacy · ${SITE_NAME}` };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className={`${fraunces.className} text-lg font-semibold text-ink-warm`}>{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-ink-warm-muted">{children}</div>
    </section>
  );
}

// Public (no sign-in needed) -- linked from the sign-in pages, and the URL
// Google's sign-in consent screen points at.
export default function PrivacyPage() {
  return (
    <div className="min-h-full flex-1 px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-2xl space-y-6 rounded-2xl border border-gold bg-surface-2 p-6 sm:p-8">
        <header>
          <h1 className={`${fraunces.className} text-3xl font-semibold text-ink-warm`}>Privacy</h1>
          <p className="mt-1 text-sm text-ink-warm-faint">Plain language, no fine print. Last updated December 2026.</p>
        </header>

        <Section title="What we store">
          <p>
            Your name, email address and password (stored securely by our sign-in provider -- we never see your password),
            and the reading data you enter yourself: books, logs, ratings, rankings, reviews, awards and the like.
          </p>
        </Section>

        <Section title="What we never do">
          <p>Your data is never sold, never shared with advertisers, and never used for anything except running {SITE_NAME} for you.</p>
        </Section>

        <Section title="Who can see what">
          <p>
            Only you, by default. You choose which sections (library, rankings, awards, stats and so on) other members can see,
            from your account page, and you can switch them off again at any time. Your daily reading log is never shared.
            Nothing is visible to anyone who isn&apos;t a signed-in member.
          </p>
        </Section>

        <Section title="Who runs things behind the scenes">
          <p>
            {SITE_NAME} is a small invite-only site run by one person for family and friends. Data is stored with Supabase,
            the site is hosted on Vercel, and account emails (like password resets) are sent through Resend. If you sign in with
            Google, Google tells us your name and email address -- nothing else.
          </p>
        </Section>

        <Section title="Deleting your account">
          <p>
            Go to your account page and use <b className="text-ink-warm">Delete my account</b>. Everything is deleted
            immediately and permanently -- there&apos;s no copy kept.
          </p>
        </Section>

        <p className="text-sm text-ink-warm-faint">
          <Link href="/" className="underline decoration-dotted underline-offset-4">
            ← Back to {SITE_NAME}
          </Link>
        </p>
      </div>
    </div>
  );
}
