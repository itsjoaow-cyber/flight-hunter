import Link from "next/link";
import { formatDate, formatDuration, formatMoney } from "@/lib/format";
import type { CalendarDay, FeaturedTrip } from "@/lib/home/featured";
import type { Deal } from "@/lib/types";
import { DataKindBadge, Freshness, priceLabel, stopsLabel } from "./deal-card";
import { Endpoint, StopsLine } from "./fare-row";
import { Icon } from "./icons";
import { PLANE_PATH } from "./logo";
import { Badge } from "./ui";

/**
 * Concept C desktop home panels (Figma 2:2): route card, deal feed, price calendar and trip summary.
 * Rendered only from `xl` by the home page. Prices appear only as demo-provider sample fares (labelled), never in live
 * mode, where the home makes no provider call and shows empty states that lead to a real search.
 */

const panel = "rounded-panel border border-line bg-surface/80 p-5 backdrop-blur";

function SampleBadge() {
  return (
    <Badge tone="amber" title="Demo data: not real prices. Connect a flight source to see live fares.">
      <span className="whitespace-nowrap">
      Sample data</span>
    </Badge>
  );
}

/** The rows the home deal feed shows: the first four sample fares (already sorted by the search). */
export const feedDeals = (trip: FeaturedTrip): Deal[] => trip.sample?.deals.slice(0, 4) ?? [];

/** Facts the route card may state, derived only from the fares we actually hold (never from coordinates we don't have). */
export function routeFacts(deals: Deal[]): { fastest?: Deal; nonstop: boolean } {
  let fastest: Deal | undefined;
  for (const d of deals) if (d.durationMinutes && (!fastest || d.durationMinutes < fastest.durationMinutes!)) fastest = d;
  return { fastest, nonstop: deals.some((d) => d.stops === 0) };
}

/** Pin positions on the map as percentages, so the city pills sit under the pins at any panel width. */
/** Measured from desktop.png (card-relative, minus the 20px padding): pins at (132,115) and (372,123), plane at (252,76). */
const MAP = { w: 516, h: 316 };
const PIN = { from: { x: (132 / MAP.w) * 100, y: (115 / MAP.h) * 100 }, to: { x: (372 / MAP.w) * 100, y: (123 / MAP.h) * 100 } };

/**
 * Route card (Figma 2:2): dotted map with an arc, city pills under the pins, then a facts row. Airports have no coordinates
 * in our data, so the map is decorative and no distance is shown; the facts row uses only the fares we hold (sample fares in
 * demo mode, labelled), and is an invitation to search in live mode.
 */
export function HomeRouteCard({ trip }: { trip: FeaturedTrip }) {
  // Only the fares visible in the feed below, so every fact can be checked against a row on screen.
  const { fastest, nonstop } = routeFacts(feedDeals(trip));
  const duration = formatDuration(fastest?.durationMinutes);
  return (
    <section aria-labelledby="home-route-title" className={`${panel} relative overflow-hidden`}>
      <h2 id="home-route-title" className="sr-only">
        Featured route: {trip.from.city} to {trip.to.city}
      </h2>
      <div className="relative">
        <svg aria-hidden focusable="false" viewBox="0 0 516 316" className="block h-auto w-full">
          <defs>
            <pattern id="home-route-dots" width="9" height="9" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.3" className="fill-line-strong" />
            </pattern>
            <radialGradient id="home-route-glow" cx="50%" cy="35%" r="60%">
              <stop offset="0%" stopColor="var(--glow)" stopOpacity="0.55" />
              <stop offset="100%" stopColor="var(--glow)" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="516" height="316" fill="url(#home-route-glow)" />
          {/* Rough continents as dot fields: North America, South America, Europe and Africa, Asia. */}
          <path
            d="M10 20h140l-6 50-34 36-30 8-16 30-30-22-24-50z M98 150l40 8 8 54-26 38-22-34z M250 20h70l8 32-26 16 18 34-8 76-30 40-22-70-18-44 8-44z M340 14h170l-6 66-56 30-40-12-30 22-38-46z"
            fill="url(#home-route-dots)"
            opacity="0.8"
            transform="scale(1 1.264)"
          />
          <path d="M132 115 Q252 37 372 123" fill="none" className="stroke-accent" strokeWidth="2.2" strokeDasharray="7 7" strokeLinecap="round" />
          <circle cx="132" cy="115" r="10" className="fill-accent" opacity="0.2" />
          <circle cx="132" cy="115" r="4.5" className="fill-accent" />
          <circle cx="372" cy="123" r="10" className="fill-accent" opacity="0.2" />
          <circle cx="372" cy="123" r="4.5" className="fill-accent" />
          <circle cx="252" cy="77" r="17" className="fill-accent" />
          <path d={PLANE_PATH} transform="translate(240 65)" className="fill-on-accent" />
        </svg>
        <p className="absolute -translate-x-1/2 translate-y-4 whitespace-nowrap rounded-full border border-accent/40 bg-canvas/80 px-3 py-1 text-label text-ink" style={{ left: `${PIN.from.x}%`, top: `${PIN.from.y}%` }}>
          {trip.from.city} <span className="text-muted">· {trip.from.code}</span>
        </p>
        <p className="absolute -translate-x-1/2 translate-y-4 whitespace-nowrap rounded-full border border-accent/40 bg-canvas/80 px-3 py-1 text-label text-ink" style={{ left: `${PIN.to.x}%`, top: `${PIN.to.y}%` }}>
          {trip.to.city} <span className="text-muted">· {trip.to.code}</span>
        </p>
      </div>
      {trip.sample && duration ? (
        <div className="mt-2 flex items-center justify-between gap-4" data-testid="home-route-facts">
          <div className="min-w-0">
            <p className="text-label text-muted">Fastest in the feed</p>
            <p className="text-body text-ink">
              <span className="text-accent-strong">{duration}</span>
              <span className="text-muted"> · </span>
              {stopsLabel(fastest!.stops)}
            </p>
          </div>
          <span aria-hidden className="hidden h-4 flex-1 bg-[repeating-linear-gradient(90deg,var(--line-strong)_0_1px,transparent_1px_5px)] opacity-80 min-[90rem]:block" />
          <p className="flex shrink-0 items-center gap-2">
            {nonstop && <Badge tone="green">Nonstop in the feed</Badge>}
            <SampleBadge />
          </p>
        </div>
      ) : (
        <div className="mt-2 flex items-center justify-between gap-4" data-testid="home-route-facts">
          <p className="text-label text-muted">Flight times and stops appear after you search this route.</p>
          <Link prefetch={false} href={`/search?${new URLSearchParams({ origin: trip.from.code, to: trip.to.code })}`} className="shrink-0 text-label font-medium text-accent-strong hover:underline">
            Search {trip.from.code} to {trip.to.code}
          </Link>
        </div>
      )}
    </section>
  );
}

/** Feed columns (Figma 2:2 deal feed, ~514px inner width at 1440): Flight, Departs, stops line, Arrives, Fare. */
const feedCols = "grid grid-cols-[minmax(0,1.6fr)_4.25rem_minmax(3.5rem,0.9fr)_4.25rem_6rem] items-center gap-x-2 min-[90rem]:gap-x-3";

/** One compact table row of the home deal feed. The data-kind badge stays on every row; coverage is in the footnote or on the row. */
function FeedRow({ deal, showCoverage }: { deal: Deal; showCoverage: boolean }) {
  const flight = deal.flightNumbers?.[0];
  const code = flight?.split(" ")[0] ?? deal.carrier?.slice(0, 2).toUpperCase();
  return (
    <article className={`${feedCols} py-2.5`}>
      <h3 className="sr-only">
        {deal.carrier ? `${deal.carrier}, ` : ""}
        {deal.origin} to {deal.destination}, {formatDate(deal.departDate)}
        {deal.returnDate ? ` to ${formatDate(deal.returnDate)}` : ", one-way"}, {stopsLabel(deal.stops)}, {priceLabel(deal)}
      </h3>
      <div className="flex min-w-0 items-center gap-2 min-[90rem]:gap-3">
        {code && (
          <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-soft font-display text-xs font-bold italic text-accent-strong ring-1 ring-line">
            {code}
          </span>
        )}
        <div className="min-w-0">
          <p className="line-clamp-2 text-body font-medium leading-tight break-words text-ink">{deal.carrier ?? code ?? "Airline not stated"}</p>
          {flight && <p className="truncate text-label text-muted">{flight}</p>}
        </div>
      </div>
      <Endpoint time={deal.departTime} airport={deal.origin} align="left" />
      <StopsLine deal={deal} />
      <Endpoint time={deal.arriveTime} airport={deal.destination} dayOffset={deal.arriveDayOffset} align="right" />
      <div className="grid justify-items-end gap-1 text-right">
        <p className="font-display text-xl font-bold leading-6 tracking-tight text-ink">
          {deal.priceIsEstimate && deal.provider !== "serpapi" && <span className="text-base font-medium text-muted">≈</span>}
          {formatMoney(deal.priceTotal, deal.currency)}
        </p>
        <DataKindBadge deal={deal} short />
        {showCoverage && <p className="text-[11px] leading-3 text-muted">{priceLabel(deal)}</p>}
      </div>
    </article>
  );
}

export function HomeDealFeed({ trip }: { trip: FeaturedTrip }) {
  const deals = feedDeals(trip);
  const href = `/search?${trip.query}`;
  // One footnote states what the prices cover when every row agrees; otherwise each row carries its own label.
  const labels = new Set(deals.map((d) => `${priceLabel(d)} · ${d.adults} ${d.adults > 1 ? "travellers" : "traveller"}`));
  const uniform = labels.size === 1 ? [...labels][0] : null;
  return (
    <section aria-labelledby="home-feed-title" className={panel}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-feed-title" className="flex items-center gap-2 text-title">
          Deal feed {trip.sample && <SampleBadge />}
        </h2>
        <Link prefetch={false} href="/public-deals" className="inline-flex min-h-11 items-center text-label text-muted hover:text-ink">
          Browse all deals
        </Link>
      </div>
      {deals.length ? (
        <>
          <div aria-hidden className={`${feedCols} border-b border-line pb-2 text-label text-muted`}>
            <span>Flight</span>
            <span>Departs</span>
            <span />
            <span className="text-right">Arrives</span>
            <span className="text-right">Fare</span>
          </div>
          <ul className="divide-y divide-line">
            {deals.map((deal) => (
              <li key={deal.id}>
                <FeedRow deal={deal} showCoverage={!uniform} />
              </li>
            ))}
          </ul>
          <p className="mt-1 border-t border-line pt-3 text-xs text-muted">
            {uniform && <>Fares are the {uniform}. </>}
            Cheapest sample fares for {trip.from.city} to {trip.to.city}: demo data, not real prices. <Freshness deal={deals[0]} />.
          </p>
        </>
      ) : (
        <div className="mt-3 grid justify-items-start gap-3 rounded-control border border-dashed border-line p-5">
          <p className="text-body">
            Fares for {trip.from.city} to {trip.to.city} appear here when you search. The home page doesn&apos;t run live searches on its own.
          </p>
          <Link prefetch={false} href={href} className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent-strong hover:underline">
            <Icon name="search" className="size-4" /> Search this route
          </Link>
        </div>
      )}
    </section>
  );
}

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** Days laid out in Monday-first weeks of seven; null pads the first and last week. */
export function weekRows(days: CalendarDay[]): (CalendarDay | null)[][] {
  const cells: (CalendarDay | null)[] = [...Array<null>(mondayIndex(days[0].date)).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** Monday-first offset of a YYYY-MM-DD date. */
const mondayIndex = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

/** Inner card inside the single right-rail panel (Figma 2:2 rail: one surface holding calendar, Surprise me, history and summary). */
const inner = "rounded-2xl border border-line bg-raised/40";

export function HomePriceCalendar({ trip }: { trip: FeaturedTrip }) {
  const days: CalendarDay[] =
    trip.sample?.days ??
    (() => {
      const out: CalendarDay[] = [];
      for (let t = Date.parse(`${trip.windowStart}T00:00:00Z`); t <= Date.parse(`${trip.windowEnd}T00:00:00Z`); t += 86_400_000)
        out.push({ date: new Date(t).toISOString().slice(0, 10) });
      return out;
    })();
  const priced = days.filter((d) => d.price != null).map((d) => d.price!);
  const lowest = priced.length ? Math.min(...priced) : null;
  const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...opts });
  // A 31-day window spans 5 or 6 week rows depending on its start weekday (which moves with today's date). Six rows use
  // shorter cells so the rail, and its "Search this trip" CTA, stays inside the 1024px frame whatever the date.
  const sixRows = mondayIndex(days[0].date) + days.length > 35;
  const range = `${fmt(days[0].date, { month: "short", day: "numeric" })} – ${fmt(days.at(-1)!.date, { month: "short", day: "numeric" })}`;
  return (
    <section aria-labelledby="home-cal-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="home-cal-title" className="text-title">
          Price calendar
        </h2>
        {trip.sample && <SampleBadge />}
      </div>
      <p className="text-label text-muted">
        {trip.sample ? `Lowest round-trip fare per day (${trip.sample.currency})` : "Lowest round-trip fare per departure day"}
      </p>
      <p className="mt-3 text-center text-body font-medium">{range}</p>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center" role="table" aria-label={`Departure days, ${range}`}>
        <div role="row" className="contents">
          {WEEKDAYS.map((w, i) => (
            <span role="columnheader" key={i} className="py-1 text-xs text-muted">
              {w}
            </span>
          ))}
        </div>
        {/* One ARIA row per week, so assistive tech reads each day under its weekday header. */}
        {weekRows(days).map((week, w) => (
          <div role="row" key={w} className="contents">
            {week.map((d, i) => {
              if (!d) return <span role="cell" key={`pad-${w}-${i}`} />;
              const low = d.price != null && d.price === lowest;
              return (
                <div
                  role="cell"
                  key={d.date}
                  className={`grid ${sixRows ? "min-h-9" : "min-h-10"} place-content-center rounded-control border text-sm ${
                    low ? "border-accent bg-accent-soft" : d.price != null ? "border-line bg-surface" : "border-dashed border-line/70 text-muted"
                  }`}
                >
                  <span className="sr-only">{fmt(d.date, { weekday: "long", month: "long", day: "numeric" })}: </span>
                  <span aria-hidden>{Number(d.date.slice(8))}</span>
                  <span className={`text-[10px] leading-3 ${low ? "font-semibold text-accent-strong" : "text-muted"}`}>
                    {d.price != null ? (
                      <>
                        {d.price}
                        <span className="sr-only"> {trip.sample?.currency} sample fare</span>
                      </>
                    ) : (
                      <>
                        <span aria-hidden>–</span>
                        {/* Without sample data nothing was priced here, so don't claim "no fare". */}
                        <span className="sr-only">{trip.sample ? "no sample fare" : "not priced here"}</span>
                      </>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {trip.sample ? (
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {lowest != null && (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full bg-accent" /> Lowest in window
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full border border-muted" /> No fare
        </span>
      </p>
      ) : (
        // Home never shows real fares (it makes no provider call), so say where they do appear.
        <p data-testid="calendar-live-empty" className="mt-3 text-label text-muted">
          The home page doesn&apos;t price these days. Search this route to see available fares in the results.
        </p>
      )}
    </section>
  );
}

/** Compact "Surprise me" row (Figma 2:2 rail): globe badge, two-line label, arrow. */
export function HomeSurpriseRow() {
  return (
    <Link prefetch={false} href="/surprise" className={`${inner} group flex min-h-[4.375rem] items-center gap-4 px-4 py-3 transition-colors hover:border-accent`}>
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-strong">
        <Icon name="globe" className="size-5" />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="text-label text-muted">Not sure where to go?</span>
        <span className="text-body font-semibold">Surprise me</span>
      </span>
      <span aria-hidden className="text-accent-strong transition-transform group-hover:translate-x-0.5">→</span>
    </Link>
  );
}

/** Polyline points for a small trend chart, oldest to newest, in a 0..w × 0..h box. */
export function trendPoints(values: number[], w = 248, h = 64): [number, number][] {
  if (!values.length) return [];
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  return values.map((v, i) => [values.length > 1 ? (i / (values.length - 1)) * w : w / 2, 4 + (1 - (v - min) / span) * (h - 8)]);
}

/**
 * Fare chart card in the slot of the frame's "Price history" card (Figma 2:2 rail).
 * The home has no recorded price history for a route (observations belong to a user's tracked fares), so it never
 * calls this "price history" or makes a "below similar" claim. In demo mode it plots the sample calendar's lowest fare
 * per departure day, labelled as such; in live mode it is an empty state that leads to a real search.
 */
export function HomeFareTrend({ trip }: { trip: FeaturedTrip }) {
  const priced = (trip.sample?.days ?? []).filter((d) => d.price != null) as Required<CalendarDay>[];
  const pts = trendPoints(priced.map((d) => d.price));
  const lowest = priced.length ? Math.min(...priced.map((d) => d.price)) : null;
  const line = pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");
  const last = pts.at(-1);
  return (
    <section aria-labelledby="home-trend-title" className={`${inner} p-4`}>
      <div className="flex items-center justify-between gap-2 text-label text-muted">
        <h2 id="home-trend-title">
          Fares by day, {trip.from.code} to {trip.to.code}
        </h2>
        {trip.sample ? <SampleBadge /> : <span>{priced.length || 31} days</span>}
      </div>
      <svg aria-hidden focusable="false" viewBox="0 0 248 64" preserveAspectRatio="none" className="mt-3 block h-16 w-full overflow-visible">
        <defs>
          <linearGradient id="home-trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity=".35" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {pts.length > 1 ? (
          <>
            <polygon points={`0,64 ${line} 248,64`} fill="url(#home-trend-fill)" />
            <polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {last && <circle cx={last[0]} cy={last[1]} r="3.5" fill="var(--accent-strong)" />}
          </>
        ) : (
          <line x1="0" y1="48" x2="248" y2="48" stroke="var(--line-strong)" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      {lowest != null && trip.sample ? (
        <p className="mt-2 flex items-baseline gap-2">
          <span className="text-title font-semibold">{formatMoney(lowest, trip.sample.currency)}</span>
          <span className="text-label text-muted">lowest sample fare in window</span>
        </p>
      ) : (
        <p className="mt-2 text-label text-muted">The trend fills in after you search this route.</p>
      )}
    </section>
  );
}

const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });

/** "22–31 Jan" within a month, "5 Jan – 4 Feb" across months. */
export function dateRange(start: string, end: string): string {
  const [a, b] = [shortDate(start), shortDate(end)];
  return start.slice(0, 7) === end.slice(0, 7) ? `${Number(start.slice(8))}–${b}` : `${a} – ${b}`;
}

/** Trip summary and the white "Search this trip" pill (Figma 2:2 rail foot). */
export function HomeTripSummary({ trip }: { trip: FeaturedTrip }) {
  const from = trip.sample?.deals[0];
  return (
    <section aria-label="Featured trip" className="grid gap-4">
      <dl className={`${inner} grid grid-cols-[auto_auto_auto] justify-between gap-x-3 px-4 min-[90rem]:whitespace-nowrap py-3 text-label`}>
        <div>
          <dt className="text-muted">Travellers</dt>
          <dd className="text-body">2 adults</dd>
        </div>
        <div>
          <dt className="text-muted">Cabin</dt>
          <dd className="text-body">Economy</dd>
        </div>
        <div>
          <dt className="text-muted">Departs</dt>
          <dd className="text-body">{dateRange(trip.windowStart, trip.windowEnd)}</dd>
        </div>
      </dl>
      <Link
        prefetch={false}
        href={`/search?${trip.query}`}
        className="flex min-h-[4.125rem] items-center justify-between gap-2 whitespace-nowrap rounded-full bg-cta py-1.5 pl-5 pr-1.5 text-sm font-semibold min-[90rem]:text-base text-on-cta hover:brightness-95"
      >
        Search this trip
        <span className="inline-flex min-h-12 items-center gap-1 rounded-full bg-accent px-3 text-on-accent">
          {from ? (
            // The qualifier stays visible beside the amount (not sr-only), so sighted users see it is a sample fare
            // even when the demo banner is scrolled away.
            <span data-testid="trip-cta-price" className="flex flex-col items-start leading-tight">
              <span>from {formatMoney(from.priceTotal, from.currency)}</span>
              <span className="text-[0.6875rem] font-medium">sample data</span>
            </span>
          ) : (
            <>
              {trip.from.code} to {trip.to.code}
            </>
          )}
          <span aria-hidden>→</span>
        </span>
      </Link>
    </section>
  );
}
