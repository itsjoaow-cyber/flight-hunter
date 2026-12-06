import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate, formatDuration, formatMoney, isStale, perTravellerAverage, timeAgo } from "@/lib/format";
import { connectionProtectionLabel, connectionProtectionOf, isCurrentQuote, priceCoverageOf } from "@/lib/deals/compare";
import type { Deal } from "@/lib/types";
import { Badge } from "./ui";

export function DataKindBadge({ deal }: { deal: Deal }) {
  switch (deal.dataKind) {
    case "live":
      if (!isCurrentQuote(deal))
        return <Badge tone="amber" title="The source returned a fare lead without confirming this amount as a current quote">Unverified price lead</Badge>;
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

function PriceCoverageBadge({ deal }: { deal: Deal }) {
  const coverage = priceCoverageOf(deal);
  if (coverage === "all_in")
    return <Badge tone="green" title="The provider confirms this party total includes mandatory charges and the baggage requested for comparison">All-in total</Badge>;
  if (coverage === "fare_only")
    return <Badge tone="blue" title="This is a fare price for the party; baggage or optional services may cost extra">Fare total · bags may cost extra</Badge>;
  return <Badge tone="amber" title="The source did not state which charges or baggage the displayed amount includes">Price coverage unknown</Badge>;
}

export function ConnectionProtectionBadge({ deal }: { deal: Deal }) {
  const label = connectionProtectionLabel(deal);
  if (!label) return null;
  const state = connectionProtectionOf(deal);
  if (state === "protected") return <Badge tone="green" title="The provider explicitly reports one protected connecting itinerary">{label}</Badge>;
  if (state === "self_transfer") return <Badge tone="red" title="The provider reports a self-transfer or separate tickets. Re-check bags, visas and minimum connection time">{label}</Badge>;
  return <Badge tone="amber" title="The source did not state whether missed-connection protection applies">{label}</Badge>;
}

export function Freshness({ deal }: { deal: Deal }) {
  return (
    <span suppressHydrationWarning>
      {deal.provider === "serpapi" && deal.dataKind === "live" ? "Search price found" : deal.dataKind === "cached" ? "Retrieved" : "Updated"} {timeAgo(deal.fetchedAt)} via {deal.providerName}
      {deal.provider === "serpapi" && deal.dataKind === "live" ? " · not yet re-checked with the airline" : ""}
    </span>
  );
}

export function BookingLink({ deal }: { deal: Deal }) {
  // SerpApi results get airline links from an on-demand booking check instead.
  if (deal.dataKind === "sample" || deal.dataKind === "test" || deal.provider === "serpapi") return null;
  return <span className="text-xs text-muted">Airline checkout unavailable</span>;
}

/** "Return JFK → LGA" when the return leg uses different airports than the outbound (metro searches). */
export function returnLeg(deal: Deal): string | null {
  if (!deal.returnDate) return null;
  const from = deal.returnOrigin ?? deal.destination;
  const to = deal.returnDestination ?? deal.origin;
  return from !== deal.destination || to !== deal.origin ? `Return ${from} → ${to}` : null;
}

/** What the headline number is, in plain words. */
export function priceLabel(deal: Deal): string {
  const coverage = priceCoverageOf(deal);
  // SerpApi round trips: Google's cheapest pairing for this outbound, before a return is chosen.
  if (deal.priceIsEstimate && deal.provider === "serpapi")
    return coverage === "all_in" ? "all-in round trip from" : "round-trip fare from";
  if (deal.priceIsEstimate)
    return coverage === "all_in" ? "estimated all-in total" : coverage === "fare_only" ? "estimated fare total" : "estimated price · coverage unknown";
  if (coverage === "all_in") return deal.returnDate ? "all-in round-trip total" : "all-in one-way total";
  if (coverage === "fare_only") return deal.returnDate ? "round-trip fare total" : "one-way fare total";
  return "price total · coverage unknown";
}

export const stopsLabel = (n: number) => (n === 0 ? "Nonstop" : `${n} stop${n > 1 ? "s" : ""}`);

/** Boarding-pass style outbound: times over airports, with duration and stops on the line between. */
function Itinerary({ deal }: { deal: Deal }) {
  const duration = formatDuration(deal.durationMinutes);
  const times = deal.departTime && deal.arriveTime;
  return (
    <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
      <h3 className="sr-only">
        {deal.origin} to {deal.destination}, {formatDate(deal.departDate)}
        {deal.returnDate ? ` to ${formatDate(deal.returnDate)}` : ", one-way"}
      </h3>
      <div aria-hidden className="grid grid-cols-[auto_1fr_auto] items-end gap-x-3">
        <div>
          {times && <p className="text-xl font-bold tracking-tight">{deal.departTime}</p>}
          <p className={times ? "text-sm font-semibold text-muted" : "text-xl font-bold tracking-tight"}>{deal.origin}</p>
        </div>
        <div className="mb-2 min-w-12 text-center text-xs text-muted">
          <p className="truncate">{[duration, stopsLabel(deal.stops)].filter(Boolean).join(" · ")}</p>
          <div className="relative mt-1 h-px bg-line">
            <span className="absolute -top-1 left-0 size-2 rounded-full border-2 border-muted bg-surface" />
            {Array.from({ length: Math.min(deal.stops, 3) }, (_, i) => (
              <span key={i} className="absolute -top-[3px] size-[7px] rounded-full bg-muted" style={{ left: `${((i + 1) / (Math.min(deal.stops, 3) + 1)) * 100}%` }} />
            ))}
            <span className="absolute -top-1 right-0 size-2 rounded-full bg-accent" />
          </div>
        </div>
        <div className="text-right">
          {times && (
            <p className="text-xl font-bold tracking-tight">
              {deal.arriveTime}
              {deal.arriveDayOffset ? <sup className="ml-0.5 text-xs font-semibold text-accent-strong">+{deal.arriveDayOffset}</sup> : null}
            </p>
          )}
          <p className={times ? "text-sm font-semibold text-muted" : "text-xl font-bold tracking-tight"}>{deal.destination}</p>
        </div>
      </div>
      <p className="mt-2 text-sm text-muted">
        {formatDate(deal.departDate)}
        {deal.returnDate ? ` – ${formatDate(deal.returnDate)} · round trip` : " · one-way"}
        {times && deal.returnDate ? " · outbound times shown" : ""}
      </p>
      {returnLeg(deal) && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{returnLeg(deal)}</p>}
    </div>
  );
}

/** Airline monogram from the first flight number (no airline logos: those are trademarks). */
/** `wrap` lets a long carrier name break onto two lines instead of truncating (narrow fare-row columns). */
export function AirlineMark({ deal, wrap = false }: { deal: Deal; wrap?: boolean }) {
  const code = deal.flightNumbers?.[0]?.split(" ")[0] ?? deal.carrier?.slice(0, 2).toUpperCase();
  if (!code) return null;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-soft font-display text-sm font-bold italic text-accent-strong ring-1 ring-line">{code}</span>
      <span className={`text-sm font-semibold ${wrap ? "line-clamp-2 leading-tight" : "truncate"}`}>{deal.carrier ?? code}</span>
    </div>
  );
}

/** Card chrome, shared with `ResultItem` so the results list keeps exactly this look below `xl`. */
export const dealCardFrame = (ribbon?: string) =>
  `h-full rounded-3xl border bg-surface p-4 shadow-lg shadow-black/20 transition-colors hover:border-accent/40 sm:p-5 ${ribbon ? "border-accent/40" : "border-line"}`;

export function DealCard({ deal, href, footer, aside, ribbon }: { deal: Deal; href?: string; footer?: ReactNode; aside?: ReactNode; ribbon?: string }) {
  return (
    <article className={dealCardFrame(ribbon)}>
      <DealCardBody deal={deal} href={href} ribbon={ribbon} />
      {aside && <div className="mt-3">{aside}</div>}
      {footer && <div className="mt-3">{footer}</div>}
    </article>
  );
}

/** Everything inside a `DealCard` except the booking-check (`aside`) and save (`footer`) controls. */
export function DealCardBody({ deal, href, ribbon }: { deal: Deal; href?: string; ribbon?: string }) {
  const perTraveller = perTravellerAverage(deal.priceTotal, deal.adults);
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <AirlineMark deal={deal} />
        {ribbon && <span className="shrink-0 rounded-full bg-success px-2.5 py-0.5 text-xs font-bold text-on-accent">{ribbon}</span>}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <Itinerary deal={deal} />
        <div className="ml-auto flex items-baseline gap-2 text-right sm:block">
          <div className="text-xs text-muted sm:hidden">
            {priceLabel(deal)}
            {perTraveller != null && <span className="block">{formatMoney(perTraveller, deal.currency)} each</span>}
          </div>
          <p className="font-display text-3xl font-bold tracking-tight">
            {deal.priceIsEstimate && deal.provider !== "serpapi" && <span className="text-base font-medium text-muted">≈</span>}
            {formatMoney(deal.priceTotal, deal.currency)}
          </p>
          <p className="hidden text-xs text-muted sm:block">
            {priceLabel(deal)} · {deal.adults} {deal.adults > 1 ? "travellers" : "traveller"}
          </p>
          {perTraveller != null && (
            <p className="hidden text-xs text-muted sm:block" title="Party total divided by travellers. Suppliers may price each traveller differently.">
              {formatMoney(perTraveller, deal.currency)} avg per traveller
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <DataKindBadge deal={deal} />
        <PriceCoverageBadge deal={deal} />
        <ConnectionProtectionBadge deal={deal} />
        {deal.notable && (
          <Badge tone="saving" title={`Median of ${deal.notable.basis}`}>
            {deal.notable.percentBelow}% below similar results
          </Badge>
        )}
        {deal.flightNumbers?.length ? <Badge>{deal.flightNumbers.join(" · ")}</Badge> : null}
        <Badge>{deal.cabin.replace("_", " ")}</Badge>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
        <Freshness deal={deal} />
        <div className="flex flex-wrap items-center gap-2">
          {href && (
            <Link prefetch={false} href={href} className="inline-flex min-h-11 items-center font-semibold text-accent-strong underline-offset-2 hover:underline">
              Details
            </Link>
          )}
          <BookingLink deal={deal} />
        </div>
      </div>
    </>
  );
}
