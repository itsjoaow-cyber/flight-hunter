import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate, formatDuration, formatMoney, isStale, perTravellerAverage, timeAgo } from "@/lib/format";
import type { Deal } from "@/lib/types";
import { Badge } from "./ui";

export function DataKindBadge({ deal }: { deal: Deal }) {
  switch (deal.dataKind) {
    case "live":
      return isStale(deal.fetchedAt) ? (
        <Badge tone="amber" title="Airline prices change constantly">Stale: re-check price</Badge>
      ) : (
        <Badge tone="green" title="Bookable offer returned by the supplier">Live offer</Badge>
      );
    case "test":
      return <Badge tone="amber" title="Provider sandbox. Prices and schedules are not real">Sandbox, not a real price</Badge>;
    case "cached":
      return <Badge tone="blue" title="Price seen earlier by the provider, not a live quote">Cached price, may have changed</Badge>;
    case "sample":
      return <Badge tone="red" title="Demo mode: generated sample data">Sample data, not a real fare</Badge>;
  }
}

export function Freshness({ deal }: { deal: Deal }) {
  return (
    <span suppressHydrationWarning>
      {deal.dataKind === "cached" ? "Retrieved" : "Updated"} {timeAgo(deal.fetchedAt)} via {deal.providerName}
    </span>
  );
}

export function BookingLink({ deal }: { deal: Deal }) {
  // SerpApi results get airline links from an on-demand booking check instead.
  if (deal.dataKind === "sample" || deal.dataKind === "test" || deal.provider === "serpapi") return null;
  return <span className="text-xs text-zinc-500">Airline checkout unavailable</span>;
}

/** "Return JFK → LGA" when the return leg uses different airports than the outbound (metro searches). */
export function returnLeg(deal: Deal): string | null {
  if (!deal.returnDate) return null;
  const from = deal.returnOrigin ?? deal.destination;
  const to = deal.returnDestination ?? deal.origin;
  return from !== deal.destination || to !== deal.origin ? `Return ${from} → ${to}` : null;
}

export function DealCard({ deal, href, footer, aside }: { deal: Deal; href?: string; footer?: ReactNode; aside?: ReactNode }) {
  const duration = formatDuration(deal.durationMinutes);
  const perTraveller = perTravellerAverage(deal.priceTotal, deal.adults);
  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <span>{deal.origin}</span>
            <span aria-label="to" className="text-zinc-400">
              {deal.returnDate ? "⇄" : "→"}
            </span>
            <span>{deal.destination}</span>
          </h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {formatDate(deal.departDate)}
            {deal.returnDate ? ` – ${formatDate(deal.returnDate)}` : " · one-way"}
          </p>
          {returnLeg(deal) && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{returnLeg(deal)}</p>}
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold tabular-nums tracking-tight">
            {deal.priceIsEstimate && <span className="text-base font-medium text-zinc-500">≈</span>}
            {formatMoney(deal.priceTotal, deal.currency)}
          </p>
          <p className="text-xs text-zinc-500">
            {deal.priceIsEstimate ? "estimated total" : "total"} · {deal.adults} {deal.adults > 1 ? "travellers" : "traveller"}
          </p>
          {perTraveller != null && (
            <p className="text-xs text-zinc-500" title="Party total divided by travellers. Suppliers may price each traveller differently.">
              ≈ {formatMoney(perTraveller, deal.currency)} avg per traveller
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <DataKindBadge deal={deal} />
        {deal.notable && (
          <Badge tone="accent" title={`Median of ${deal.notable.basis}`}>
            {deal.notable.percentBelow}% below similar results
          </Badge>
        )}
        <Badge>{deal.stops === 0 ? "Direct" : `${deal.stops} stop${deal.stops > 1 ? "s" : ""}`}</Badge>
        {duration && <Badge>{duration}{deal.returnDate ? " total" : ""}</Badge>}
        {deal.carrier && <Badge>{deal.carrier}</Badge>}
        {deal.flightNumbers?.length ? <Badge>{deal.flightNumbers.join(" · ")}</Badge> : null}
        <Badge>{deal.cabin.replace("_", " ")}</Badge>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800">
        <Freshness deal={deal} />
        <div className="flex flex-wrap items-center gap-2">
          {aside}
          {href && (
            <Link href={href} className="font-medium text-accent-strong underline-offset-2 hover:underline dark:text-orange-300">
              Details
            </Link>
          )}
          <BookingLink deal={deal} />
        </div>
      </div>
      {footer && <div className="mt-3">{footer}</div>}
    </article>
  );
}
