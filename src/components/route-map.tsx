import { PLANE_PATH } from "./logo";

export type RoutePoint = { code: string; city: string };

/**
 * Concept C route map (desktop rail). The arc is decorative only. The airports have no coordinates in our data,
 * so it shows no distance, no flight path and no price. The visible text carries all the meaning.
 */
export function RouteMap({ from, to, extra = 0 }: { from: RoutePoint; to: RoutePoint | null; extra?: number }) {
  const toLabel = to ? `${to.city}${extra > 0 ? ` +${extra} more` : ""}` : "Anywhere";
  return (
    <section aria-labelledby="route-map-title" className="relative overflow-hidden rounded-panel border border-line bg-surface p-4 sm:p-5">
      <h2 id="route-map-title" className="sr-only">
        Route: {from.city} to {toLabel}
      </h2>
      <svg viewBox="0 0 320 150" aria-hidden className="block h-auto w-full" focusable="false">
        <defs>
          <pattern id="route-map-dots" width="8" height="8" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1.1" className="fill-line-strong" />
          </pattern>
          <radialGradient id="route-map-glow" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="var(--glow)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--glow)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="320" height="150" fill="url(#route-map-glow)" />
        <rect width="320" height="150" fill="url(#route-map-dots)" opacity="0.6" />
        <path d="M48 112 Q160 8 272 112" fill="none" className="stroke-accent" strokeWidth="2" strokeDasharray="6 6" strokeLinecap="round" />
        <circle cx="48" cy="112" r="9" className="fill-accent" opacity="0.2" />
        <circle cx="48" cy="112" r="4.5" className="fill-accent" />
        <circle cx="272" cy="112" r="9" className="fill-accent" opacity="0.2" />
        <circle cx="272" cy="112" r="4.5" className="fill-accent" />
        <circle cx="160" cy="60" r="15" className="fill-accent" />
        <path d={PLANE_PATH} transform="translate(149 49) scale(0.92)" className="fill-on-accent" />
      </svg>
      <div className="mt-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-2xl font-bold tracking-tight">{from.code}</p>
          <p className="truncate text-label text-muted">{from.city}</p>
        </div>
        <div className="min-w-0 text-right">
          <p className="text-2xl font-bold tracking-tight">{to ? to.code : "ANY"}</p>
          <p className="truncate text-label text-muted">{toLabel}</p>
        </div>
      </div>
    </section>
  );
}
