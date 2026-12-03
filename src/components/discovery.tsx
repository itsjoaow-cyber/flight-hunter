"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { photoFor } from "@/lib/destinations/photos";
import { formatDate, formatDuration, formatMoney } from "@/lib/format";
import type { ExploreLead } from "@/lib/providers/serpapi";
import { REGIONS, REGION_CODES, type Region } from "@/lib/types";
import { Icon } from "./icons";
import { input } from "./ui";

const compact = `${input} w-auto min-h-11 py-2`;
const chip = (on: boolean) =>
  `inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-colors ${on ? "border-accent bg-accent-soft text-accent-strong" : "border-line text-muted hover:border-accent hover:text-ink"}`;
// Leaving Thursday to Saturday, so a trip can start with a weekend.
const isWeekend = (l: ExploreLead) => [4, 5, 6].includes(new Date(`${l.departDate}T00:00:00Z`).getUTCDay());
const LENGTHS = [
  { label: "Weekend", min: 2, max: 3 },
  { label: "1 week", min: 5, max: 8 },
  { label: "2 weeks", min: 10, max: 15 },
];

/** Destination ideas for an "anywhere" search. Each card opens a normal exact search for live fares. */
export function Discovery({ leads, homeCountry, searchBase, query, region, adults, monthNote }: {
  leads: ExploreLead[]; homeCountry?: string; searchBase: Record<string, string>; query: string; region?: Region; adults: number; monthNote?: string;
}) {
  const [scope, setScope] = useState<"all" | "domestic" | "international">("all");
  const [nonstop, setNonstop] = useState(false);
  const [weekends, setWeekends] = useState(false);
  const top = leads.length ? Math.ceil(Math.max(...leads.map((l) => l.price)) / 50) * 50 : 0;
  const [budget, setBudget] = useState(top);
  const [sort, setSort] = useState<"price" | "duration">("price");
  const shown = useMemo(
    () =>
      leads
        .filter((l) => (scope === "all" || (scope === "domestic") === (l.country === homeCountry)) && (!nonstop || l.stops === 0) && (!weekends || isWeekend(l)) && l.price <= budget)
        .sort((a, b) => (sort === "price" ? a.price - b.price : (a.durationMinutes ?? Infinity) - (b.durationMinutes ?? Infinity))),
    [leads, scope, nonstop, weekends, budget, sort, homeCountry],
  );
  const currency = leads[0]?.currency ?? "USD";
  const check = (l: ExploreLead) =>
    `/search?${new URLSearchParams({ ...searchBase, to: l.destination, dateMode: "exact", depart: l.departDate, ...(l.returnDate ? { return: l.returnDate } : { oneWay: "1" }) })}`;
  // Region and trip length change what Google Explore is asked, so they are links (a new, cached search).
  const withParams = (set: Record<string, string | undefined>) => {
    const p = new URLSearchParams(query);
    for (const [k, v] of Object.entries(set)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    return `/search?${p}`;
  };
  const params = new URLSearchParams(query);
  const flexible = params.get("dateMode") === "flexible" && params.get("oneWay") !== "1";

  return (
    <section aria-labelledby="disc-h" className="grid gap-4" data-testid="discovery">
      <div>
        <h2 id="disc-h" className="text-2xl font-bold">Where you could go{region ? ` in ${REGIONS[region].label}` : ""}</h2>
        <p className="text-sm text-muted">{shown.length === leads.length ? leads.length : `${shown.length} of ${leads.length}`} destinations from Google Flights Explore{monthNote ? ` · ${monthNote}` : ""}</p>
      </div>

      <nav aria-label="Regions" className="chip-row -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Link prefetch={false} href={withParams({ region: undefined })} rel="nofollow" aria-current={!region ? "page" : undefined} className={chip(!region)}>Anywhere</Link>
        {REGION_CODES.map((r) => (
          <Link prefetch={false} key={r} href={withParams({ region: r })} rel="nofollow" aria-current={region === r ? "page" : undefined} className={chip(region === r)}>{REGIONS[r].label}</Link>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {flexible && (
          <div role="group" aria-label="Trip length" className="flex flex-wrap gap-2">
            {LENGTHS.map((t) => {
              const on = params.get("tripMin") === String(t.min) && params.get("tripMax") === String(t.max);
              return <Link prefetch={false} key={t.label} rel="nofollow" href={withParams({ tripMin: String(t.min), tripMax: String(t.max) })} aria-current={on ? "true" : undefined} className={chip(on)}>{t.label}</Link>;
            })}
          </div>
        )}
        <button type="button" aria-pressed={weekends} onClick={() => setWeekends((v) => !v)} className={chip(weekends)}>Thu–Sat departures</button>
        <button type="button" aria-pressed={nonstop} onClick={() => setNonstop((v) => !v)} className={chip(nonstop)}>Nonstop</button>
        <label className="flex items-center gap-2">
          <span className="sr-only">Show</span>
          <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className={compact}>
            <option value="all">Everywhere</option>
            <option value="international">International</option>
            <option value="domestic">Domestic</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="sr-only">Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={compact}>
            <option value="price">Lowest price</option>
            <option value="duration">Shortest flight</option>
          </select>
        </label>
        <label className="flex min-w-56 flex-1 items-center gap-3 sm:max-w-xs">
          <span className="whitespace-nowrap text-muted">Up to <strong className="text-ink">{formatMoney(budget, currency)}</strong></span>
          <input type="range" min={0} max={top} step={25} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-full accent-accent" aria-label="Maximum price for your party" />
        </label>
      </div>

      {shown.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((l) => (
            <LeadCard key={l.destination} l={l} href={check(l)} adults={adults} />
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{leads.length ? "No destinations match these filters." : `Google Explore returned no destinations${region ? ` in ${REGIONS[region].label}` : ""} for these dates. Try another region or trip length.`}</p>
      )}
      <p className="text-xs text-muted">
        Explore prices are Google&apos;s recent party totals for those dates, in your currency. They are leads, not checked fares: open one to search live fares and continue to the airline. Ground transport, bags and fare rules aren&apos;t included. Destination photos: Unsplash License.
      </p>
    </section>
  );
}

/** One Explore destination: photo, party price, dates and a link to a normal live search for those dates. */
export function LeadCard({ l, href, adults, hero, children }: { l: ExploreLead; href: string; adults: number; hero?: boolean; children?: React.ReactNode }) {
  const photo = photoFor(l.destination);
  return (
    <li className={`grid overflow-hidden rounded-3xl border bg-surface shadow-lg shadow-black/20 ${hero ? "border-accent/50 sm:grid-cols-[1.4fr_1fr]" : "border-line"}`}>
      <div className={`relative bg-soft ${hero ? "aspect-[16/9] sm:aspect-auto sm:min-h-72" : "aspect-[16/9]"}`}>
        {photo ? (
          <Image src={photo.src} alt="" fill sizes={hero ? "(min-width: 640px) 60vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"} priority={hero} className="object-cover" />
        ) : (
          <div aria-hidden className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_30%_20%,rgb(0_191_255/.25),transparent_60%)]">
            <Icon name="plane" className="size-10 text-accent/60" />
          </div>
        )}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
          <div className="min-w-0">
            <p className={`truncate font-display font-bold italic text-white ${hero ? "text-3xl" : "text-xl"}`}>{l.name}</p>
            <p className="truncate text-xs text-white/80">{[l.country, l.destination].filter(Boolean).join(" · ")}</p>
          </div>
          <p className={`shrink-0 rounded-full bg-canvas/80 px-3 py-1 font-display font-bold text-ink ${hero ? "text-2xl" : "text-lg"}`}>{formatMoney(l.price, l.currency)}</p>
        </div>
        {photo && (
          <a href={photo.page} target="_blank" rel="noopener noreferrer" aria-label={`Photo by ${photo.photographer} on Unsplash (opens in a new tab)`} className="absolute right-2 top-2 inline-flex min-h-6 items-center rounded bg-black/55 px-2 text-[11px] text-white/90 hover:underline">
            {photo.photographer} / Unsplash
          </a>
        )}
      </div>
      <div className={`grid content-start gap-1 ${hero ? "p-5" : "p-4"}`}>
        {children}
        <p className="text-sm">
          {formatDate(l.departDate)}{l.returnDate ? ` – ${formatDate(l.returnDate)}` : " · one way"}
          <span className="text-muted"> · {adults > 1 ? `${adults} travellers` : "1 traveller"}</span>
        </p>
        <p className="text-xs text-muted">
          {[l.stops === 0 ? "Nonstop" : l.stops ? `${l.stops} stop${l.stops > 1 ? "s" : ""}` : null, formatDuration(l.durationMinutes), l.airline].filter(Boolean).join(" · ")}
        </p>
        <Link prefetch={false} href={href} rel="nofollow" aria-label={`Check live fares to ${l.name}`} className="mt-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-accent/40 px-4 text-sm font-semibold text-accent-strong transition-colors hover:bg-accent-soft">
          <Icon name="search" className="size-4" /> Check live fares
        </Link>
      </div>
    </li>
  );
}
