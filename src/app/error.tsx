"use client";

import { btn } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Never render error.message: it may contain internal details.
  return (
    <div role="alert" className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">This is on our side. Your saved data is safe. Try again in a moment.</p>
      <button onClick={reset} className={`${btn.primary} mt-6`}>
        Try again
      </button>
    </div>
  );
}
