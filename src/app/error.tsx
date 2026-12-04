"use client";

import { btn } from "@/components/ui";

// `retry` re-fetches server data for the segment; `reset` would only re-render the stale error state.
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  // Never render error.message: it may contain internal details.
  return (
    <div role="alert" className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">This is on our side. Your saved data is safe. Try again in a moment.</p>
      <button onClick={() => retry()} className={`${btn.primary} mt-6`}>
        Try again
      </button>
    </div>
  );
}
