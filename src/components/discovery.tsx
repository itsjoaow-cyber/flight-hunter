"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatDate, formatDuration, formatMoney } from "@/lib/format";
import type { ExploreLead } from "@/lib/providers/serpapi";
import { Icon } from "./icons";
import { input } from "./ui";

const compact = `${input} w-auto min-h-11 py-2`;

/** Destination ideas for an "anywhere" search. Each card opens a normal exact search for live fares. */
export function Discovery({ leads, homeCountry, searchBase, adults, monthNote }: {
  leads: ExploreLead[]; homeCountry?: string; searchBase: Record<string, string>; adults: number; monthNote?: string;
}) {
  const [scope, setScope] = useState<"all" | "domestic" | "international">("all");
  const [nonstop, setNonstop] = useState(false);
  const [sort, setSort] = useState<"price" | "duration">("price");
  const shown = useMemo(
    () =>
      leads
        .filter((l) => (scope === "all" || (scope === "domestic") === (l.country === homeCountry)) && (!nonstop || l.stops === 0))
        .sort((a, b) => (sort === "price" ? a.price - b.price : (a.durationMinutes ?? Infinity) - (b.durationMinutes ?? Infinity))),
    [leads, scope, nonstop, sort, homeCountry],
  );
  const check = (l: ExploreLead) =>
    `/search?${new URLSearchParams({ ...searchBase, to: l.destination, dateMode: "exact", depart: l.departDate, ...(l.returnDate ? { return: l.returnDate } : { oneWay: "1" }) })}`;

  return (
    <section aria-labelledby="disc-h" className="grid gap-4" data-testid="discovery">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="disc-h" className="text-xl font-bold">Where you could go</h2>
          <p className="text-sm text-muted">{leads.length} destinations from Google Flights Explore{monthNote ? ` · ${monthNote}` : ""}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-muted">Show</span>
            <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className={compact}>
              <option value="all">Everywhere</option>
              <option value="international">International</option>
              <option value="domestic">Domestic</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-muted">Sort</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={compact}>
              <option value="price">Lowest price</option>
              <option value="duration">Shortest flight</option>
            </select>
          </label>
          <label className="inline-flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={nonstop} onChange={(e) => setNonstop(e.target.checked)} className="size-4 accent-accent" /> Nonstop
          </label>
        </div>
      </div>

      {shown.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((l) => (
            <li key={l.destination} className="grid gap-2 rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold">{l.name}</p>
                  <p className="truncate text-sm text-muted">{[l.country, l.destination].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-bold tracking-tight">{formatMoney(l.price, l.currency)}</p>
                  <p className="text-xs text-muted">{adults > 1 ? `${adults} travellers` : "1 traveller"}</p>
                </div>
              </div>
              <p className="text-sm">
                {formatDate(l.departDate)}{l.returnDate ? ` – ${formatDate(l.returnDate)}` : " · one way"}
              </p>
              <p className="text-xs text-muted">
                {[l.stops === 0 ? "Nonstop" : l.stops ? `${l.stops} stop${l.stops > 1 ? "s" : ""}` : null, formatDuration(l.durationMinutes), l.airline].filter(Boolean).join(" · ")}
              </p>
              <Link href={check(l)} aria-label={`Check live fares to ${l.name}`} className="mt-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-accent/40 px-4 text-sm font-semibold text-accent-strong transition-colors hover:bg-accent-soft">
                <Icon name="search" className="size-4" /> Check live fares
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">No destinations match these filters.</p>
      )}
      <p className="text-xs text-muted">
        Explore prices are Google&apos;s recent prices for those dates, in your currency. They are leads, not checked fares: open one to search live fares and continue to the airline. Ground transport, bags and fare rules aren&apos;t included.
      </p>
    </section>
  );
}
