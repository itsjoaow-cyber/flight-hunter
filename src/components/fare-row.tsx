import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate, formatDuration, formatMoney, perTravellerAverage } from "@/lib/format";
import type { Deal } from "@/lib/types";
import { AirlineMark, BookingLink, ConnectionProtectionBadge, DataKindBadge, Freshness, priceLabel, returnLeg, stopsLabel } from "./deal-card";
import { Badge } from "./ui";

/** Departure or arrival column: time over airport, or the airport alone when the provider gave no times. */
function Endpoint({ time, airport, dayOffset, align }: { time?: string; airport: string; dayOffset?: number; align: "left" | "right" }) {
  return (
    <div className={align === "right" ? "text-right" : ""}>
      {time ? (
        <>
          <p className="text-body font-medium text-ink">
            {time}
            {dayOffset ? <sup className="ml-0.5 text-xs font-semibold text-accent-strong">+{dayOffset}</sup> : null}
          </p>
          <p className="text-label text-muted">{airport}</p>
        </>
      ) : (
        <p className="text-body font-medium text-ink">{airport}</p>
      )}
    </div>
  );
}

/** Duration above and stops below a line from a hollow origin dot to a cyan destination dot. */
function StopsLine({ deal }: { deal: Deal }) {
  const stops = Math.min(deal.stops, 3);
  return (
    <div className="min-w-16 text-center text-xs text-muted">
      <p className="truncate">{formatDuration(deal.durationMinutes) ?? " "}</p>
      <div className="relative my-1.5 h-px bg-line-strong">
        <span className="absolute -top-[3px] left-0 size-[7px] rounded-full border border-muted bg-surface" />
        {Array.from({ length: stops }, (_, i) => (
          <span key={i} className="absolute -top-[3px] size-[7px] rounded-full bg-muted" style={{ left: `calc(${((i + 1) / (stops + 1)) * 100}% - 3px)` }} />
        ))}
        <span className="absolute -top-[3px] right-0 size-[7px] rounded-full bg-accent" />
      </div>
      <p className="truncate">{stopsLabel(deal.stops)}</p>
    </div>
  );
}

/**
 * Concept C fare row (Figma Components 2:147, desktop Deal feed in 2:2).
 *
 * A compact, scannable alternative to `DealCard` for desktop lists. It carries the same honest
 * labels: `dataKind`, what the price covers, freshness and source, and connection protection.
 * The warm savings badge appears only when `annotateNotable` set `deal.notable`.
 * `aside` and `footer` take the same booking-check and save controls as `DealCard`.
 */
export function FareRow({ deal, href, aside, footer, selected = false, ribbon }: { deal: Deal; href?: string; aside?: ReactNode; footer?: ReactNode; selected?: boolean; ribbon?: string }) {
  return (
    <article
      aria-current={selected || undefined}
      className={`@container rounded-control border px-4 py-3 transition-colors hover:border-line-strong ${
        selected ? "border-accent/50 bg-raised shadow-[inset_3px_0_0_var(--accent)]" : "border-line bg-surface"
      }`}
    >
      <FareRowBody deal={deal} href={href} ribbon={ribbon} />
      {aside && <div className="mt-3">{aside}</div>}
      {footer && <div className="mt-3">{footer}</div>}
    </article>
  );
}

/**
 * Everything inside a `FareRow` except the booking-check (`aside`) and save (`footer`) controls.
 * Its columns respond to the nearest `@container` ancestor, so the wrapper must set one.
 * `ribbon` is the `priceRibbonFor` claim, shown only where `DealCard` would show it.
 */
export function FareRowBody({ deal, href, ribbon }: { deal: Deal; href?: string; ribbon?: string }) {
  const flight = deal.flightNumbers?.[0];
  const leg = returnLeg(deal);
  const perTraveller = perTravellerAverage(deal.priceTotal, deal.adults);
  return (
    <>
      {ribbon && (
        <p className="mb-2">
          <span className="inline-block rounded-full bg-success px-2.5 py-0.5 text-xs font-bold text-on-accent">{ribbon}</span>
        </p>
      )}
      <h3 className="sr-only">
        {deal.carrier ? `${deal.carrier}, ` : ""}
        {deal.origin} to {deal.destination}, {formatDate(deal.departDate)}
        {deal.returnDate ? ` to ${formatDate(deal.returnDate)}` : ", one-way"}, {stopsLabel(deal.stops)}
      </h3>

      <div
        data-fare-row-grid
        className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 @md:grid-cols-[minmax(0,1.4fr)_auto_minmax(3.5rem,0.8fr)_auto_minmax(6.5rem,7.5rem)] @md:gap-x-3 @xl:grid-cols-[minmax(8rem,1.2fr)_auto_minmax(4rem,1fr)_auto_minmax(10rem,11.5rem)] @3xl:grid-cols-[minmax(9rem,1.2fr)_4.5rem_minmax(5rem,1fr)_4.5rem_minmax(9rem,13rem)] @3xl:gap-x-4"
      >
        <div className="col-span-2 flex min-w-0 items-center justify-between gap-2 @md:col-span-1">
          <AirlineMark deal={deal} wrap />
          {flight && <span className="shrink-0 text-label text-muted @md:hidden">{flight}</span>}
        </div>

        <div className="col-span-2 grid grid-cols-[auto_1fr_auto] items-center gap-x-4 @md:contents">
          <Endpoint time={deal.departTime} airport={deal.origin} align="left" />
          <StopsLine deal={deal} />
          <Endpoint time={deal.arriveTime} airport={deal.destination} dayOffset={deal.arriveDayOffset} align="right" />
        </div>

        <div className="col-span-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 @md:col-span-1 @md:block @md:text-right">
          <div className="shrink-0 @md:hidden">
            <DataKindBadge deal={deal} />
          </div>
          <div className="ml-auto min-w-[11rem] text-right @md:min-w-0">
            <p className="font-display text-xl font-bold tracking-tight text-ink">
              {deal.priceIsEstimate && deal.provider !== "serpapi" && <span className="text-base font-medium text-muted">≈</span>}
              {formatMoney(deal.priceTotal, deal.currency)}
            </p>
            <p className="text-xs text-muted">
              {priceLabel(deal)} · {deal.adults} {deal.adults > 1 ? "travellers" : "traveller"}
            </p>
            {perTraveller != null && (
              <p className="text-xs text-muted" title="Party total divided by travellers. Suppliers may price each traveller differently.">
                {formatMoney(perTraveller, deal.currency)} avg each
              </p>
            )}
          </div>
          <div className="mt-1 hidden @md:block">
            <DataKindBadge deal={deal} />
          </div>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-2 text-xs text-muted">
        {flight && <span className="hidden @md:inline">{deal.flightNumbers?.join(" · ")}</span>}
        <span>
          {formatDate(deal.departDate)}
          {deal.returnDate ? ` – ${formatDate(deal.returnDate)} · round trip` : " · one-way"}
        </span>
        <span className="capitalize">{deal.cabin.replace("_", " ")}</span>
        {leg && <span className="font-medium text-caution">{leg}</span>}
        <ConnectionProtectionBadge deal={deal} />
        {deal.notable && (
          <Badge tone="saving" title={`Median of ${deal.notable.basis}`}>
            {deal.notable.percentBelow}% below similar results
          </Badge>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-x-3">
          <Freshness deal={deal} />
          {href && (
            <Link prefetch={false} href={href} className="inline-flex min-h-11 items-center font-semibold text-accent-strong underline-offset-2 hover:underline">
              Details
            </Link>
          )}
          <BookingLink deal={deal} />
        </span>
      </div>
    </>
  );
}
