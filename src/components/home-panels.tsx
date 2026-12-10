import Link from "next/link";
import { formatMoney } from "@/lib/format";
import type { CalendarDay, FeaturedTrip } from "@/lib/home/featured";
import { FareRow } from "./fare-row";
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

/** Decorative route: two airports and an arc. Airports have no coordinates in our data, so no distance or path is implied. */
export function HomeRouteCard({ trip }: { trip: FeaturedTrip }) {
  return (
    <section aria-labelledby="home-route-title" className={`${panel} relative overflow-hidden`}>
      <h2 id="home-route-title" className="sr-only">
        Featured route: {trip.from.city} to {trip.to.city}
      </h2>
      <svg aria-hidden focusable="false" viewBox="0 0 516 250" className="block h-auto w-full">
        <defs>
          <pattern id="home-route-dots" width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.3" className="fill-line-strong" />
          </pattern>
          <radialGradient id="home-route-glow" cx="50%" cy="35%" r="60%">
            <stop offset="0%" stopColor="var(--glow)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--glow)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="516" height="250" fill="url(#home-route-glow)" />
        {/* Rough continents as dot fields: North America, South America, Europe and Africa, Asia. */}
        <path
          d="M10 20h140l-6 50-34 36-30 8-16 30-30-22-24-50z M98 150l40 8 8 54-26 38-22-34z M250 20h70l8 32-26 16 18 34-8 76-30 40-22-70-18-44 8-44z M340 14h170l-6 66-56 30-40-12-30 22-38-46z"
          fill="url(#home-route-dots)"
          opacity="0.8"
        />
        <path d="M120 112 Q250 10 372 112" fill="none" className="stroke-accent" strokeWidth="2.2" strokeDasharray="7 7" strokeLinecap="round" />
        <circle cx="120" cy="112" r="10" className="fill-accent" opacity="0.2" />
        <circle cx="120" cy="112" r="4.5" className="fill-accent" />
        <circle cx="372" cy="112" r="10" className="fill-accent" opacity="0.2" />
        <circle cx="372" cy="112" r="4.5" className="fill-accent" />
        <circle cx="248" cy="62" r="17" className="fill-accent" />
        <path d={PLANE_PATH} transform="translate(236 50)" className="fill-on-accent" />
      </svg>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="flex flex-wrap items-center gap-2 text-body">
          <span className="rounded-full border border-line-strong bg-canvas/60 px-3 py-1">
            {trip.from.city} <span className="text-muted">· {trip.from.code}</span>
          </span>
          <span aria-hidden className="text-accent">→</span>
          <span className="rounded-full border border-line-strong bg-canvas/60 px-3 py-1">
            {trip.to.city} <span className="text-muted">· {trip.to.code}</span>
          </span>
        </p>
        <p className="text-label text-muted">Featured route</p>
      </div>
    </section>
  );
}

export function HomeDealFeed({ trip }: { trip: FeaturedTrip }) {
  const deals = trip.sample?.deals.slice(0, 4) ?? [];
  const href = `/search?${trip.query}`;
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
          <p className="mb-3 text-label text-muted">
            Cheapest sample fares for {trip.from.city} to {trip.to.city}. Demo data, not real prices.
          </p>
          <ul className="grid gap-2">
            {deals.map((deal) => (
              <li key={deal.id}>
                <FareRow deal={deal} />
              </li>
            ))}
          </ul>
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

function CalendarCell({ day, low, sample, fmt }: { day: CalendarDay; low: boolean; sample: FeaturedTrip["sample"]; fmt: (iso: string, o: Intl.DateTimeFormatOptions) => string }) {
  return (
    <div
      role="cell"
      className={`grid min-h-11 place-content-center rounded-control border text-sm ${
        low ? "border-accent bg-accent-soft" : day.price != null ? "border-line bg-surface" : "border-dashed border-line/70 text-muted"
      }`}
    >
      <span className="sr-only">{fmt(day.date, { weekday: "long", month: "long", day: "numeric" })}: </span>
      <span aria-hidden>{Number(day.date.slice(8))}</span>
      <span className={`text-[10px] leading-3 ${low ? "font-semibold text-accent-strong" : "text-muted"}`}>
        {day.price != null ? (
          <>
            {day.price}
            <span className="sr-only"> {sample?.currency} sample fare</span>
          </>
        ) : (
          <>
            <span aria-hidden>–</span>
            {/* Without sample data nothing was priced here, so don't claim "no fare". */}
            <span className="sr-only">{sample ? "no sample fare" : "not priced here"}</span>
          </>
        )}
      </span>
    </div>
  );
}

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
  const range = `${fmt(days[0].date, { month: "short", day: "numeric" })} – ${fmt(days.at(-1)!.date, { month: "short", day: "numeric" })}`;
  return (
    <section aria-labelledby="home-cal-title" className={panel}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="home-cal-title" className="text-title">
            Price calendar
          </h2>
          <p className="text-label text-muted">
            {trip.sample ? `Lowest sample round-trip fare per departure day (${trip.sample.currency})` : "Lowest round-trip fare per departure day"}
          </p>
        </div>
        {trip.sample && <SampleBadge />}
      </div>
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
            {week.map((d, i) =>
              d ? (
                <CalendarCell key={d.date} day={d} low={d.price != null && d.price === lowest} sample={trip.sample} fmt={fmt} />
              ) : (
                <span role="cell" key={`pad-${w}-${i}`} />
              ),
            )}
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

/** Trip summary and the white "Search this trip" pill (Figma 2:2 rail foot). */
export function HomeTripSummary({ trip }: { trip: FeaturedTrip }) {
  const from = trip.sample?.deals[0];
  return (
    <section aria-label="Featured trip" className="grid gap-3">
      <dl className={`${panel} grid grid-cols-3 gap-2 py-4 text-label`}>
        <div>
          <dt className="text-muted">Travellers</dt>
          <dd className="text-body">2 adults</dd>
        </div>
        <div>
          <dt className="text-muted">Cabin</dt>
          <dd className="text-body">Economy</dd>
        </div>
        <div>
          <dt className="text-muted">Stay</dt>
          <dd className="text-body">7 nights</dd>
        </div>
      </dl>
      <Link
        prefetch={false}
        href={`/search?${trip.query}`}
        className="flex min-h-14 items-center justify-between gap-3 rounded-full bg-cta py-1.5 pl-6 pr-1.5 font-semibold text-on-cta hover:brightness-95"
      >
        Search this trip
        <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent px-4 text-on-accent">
          {from ? (
            <>
              from {formatMoney(from.priceTotal, from.currency)}
              {/* Visible, not sr-only: sighted users must see this is a sample price even when the demo banner is offscreen. */}
              <span data-testid="trip-summary-sample" className="rounded-full bg-on-accent/15 px-2 py-0.5 text-xs font-semibold">
                sample
              </span>
            </>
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
