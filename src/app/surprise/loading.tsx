export default function Loading() {
  return (
    <div role="status" aria-label="Hunting for the cheapest destinations" className="grid gap-5">
      <div className="h-64 animate-pulse rounded-3xl bg-soft" />
      <p className="flex items-center gap-2 text-sm text-muted">
        <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-accent border-r-transparent" />
        Hunting the world for the cheapest fares… this can take up to 20 seconds.
      </p>
      <div className="h-72 animate-pulse rounded-3xl bg-soft" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[16/11] animate-pulse rounded-3xl bg-soft" />)}
      </div>
    </div>
  );
}
