export default function Loading() {
  return (
    <div role="status" aria-label="Searching for fares" className="grid gap-4">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
      <p className="text-sm text-zinc-500">Asking providers for fares… this can take up to 15 seconds.</p>
      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-40 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/70" />
        ))}
      </div>
    </div>
  );
}
