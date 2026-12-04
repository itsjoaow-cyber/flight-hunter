export default function Loading() {
  return (
    <div role="status" aria-label="Loading group" className="mx-auto grid max-w-3xl gap-5">
      <div className="h-8 w-1/3 animate-pulse rounded-xl bg-soft" />
      <p className="flex items-center gap-2 text-sm text-muted">
        <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-accent border-r-transparent" />
        Loading group fares and members…
      </p>
      <div className="h-56 animate-pulse rounded-3xl bg-soft" />
      <div className="h-32 animate-pulse rounded-3xl bg-soft" />
    </div>
  );
}
