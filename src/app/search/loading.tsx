export default function Loading() {
  return (
    <div role="status" aria-label="Searching for fares" className="grid gap-5">
      <div className="grid gap-2">
        <div className="h-3 w-16 animate-pulse rounded bg-soft" />
        <div className="h-8 w-64 max-w-full animate-pulse rounded-lg bg-soft" />
        <div className="flex gap-1.5">
          {[28, 20, 16, 18].map((w) => (
            <div key={w} className="h-7 animate-pulse rounded-full bg-soft" style={{ width: `${w * 4}px` }} />
          ))}
        </div>
      </div>
      <p className="flex items-center gap-2 text-sm text-muted">
        <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-accent border-r-transparent" />
        Checking prices with each source… this can take up to 15 seconds.
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex justify-between gap-4">
              <div className="grid flex-1 gap-2">
                <div className="h-6 w-3/4 animate-pulse rounded bg-soft" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-soft" />
              </div>
              <div className="h-8 w-20 animate-pulse rounded bg-soft" />
            </div>
            <div className="mt-4 flex gap-1.5">
              <div className="h-5 w-16 animate-pulse rounded-full bg-soft" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-soft" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
