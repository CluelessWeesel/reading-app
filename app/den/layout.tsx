import Link from "next/link";
import { fraunces } from "../shared/fonts";
import { DenTabs } from "./DenTabs";

// The Den: what everyone you can see is reading. Each tab checks sharing
// itself (via app/den/data.ts or the People query).
export default function DenLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h1 className={`${fraunces.className} text-3xl font-semibold text-ink-warm sm:text-4xl`}>The Den</h1>
            <p className="mt-1 text-sm text-ink-warm-faint">
              From everyone sharing their library. Choose what you share from{" "}
              <Link href="/account" className="underline decoration-dotted underline-offset-4">
                your account
              </Link>
              .
            </p>
          </div>
          <DenTabs />
        </div>
        {children}
      </div>
    </div>
  );
}
