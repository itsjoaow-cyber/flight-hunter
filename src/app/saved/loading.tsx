export default function Loading() {
  return (
    <div role="status" aria-label="Loading your saved items" className="grid gap-5">
      <div className="h-16 w-2/3 animate-pulse rounded-2xl bg-soft" />
      <p className="flex items-center gap-2 text-sm text-muted">
        <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-accent border-r-transparent" />
        Loading your saved fares, searches and alerts…
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-40 animate-pulse rounded-3xl bg-soft" />)}
      </div>
    </div>
  );
}
