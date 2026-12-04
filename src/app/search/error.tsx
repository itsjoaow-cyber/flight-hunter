"use client";

import Link from "next/link";
import { btn } from "@/components/ui";

// Search-specific boundary: keeps the shell and tells people no prices were shown (never implies results).
export default function SearchError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-semibold">We couldn&apos;t load fares</h1>
      <p className="mt-2 text-sm text-muted">
        The search failed before any prices were shown, so nothing here is out of date. Try again, or change your search.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button onClick={() => retry()} className={btn.primary}>
          Try again
        </button>
        <Link href="/" className={btn.secondary}>
          Edit search
        </Link>
      </div>
    </div>
  );
}
