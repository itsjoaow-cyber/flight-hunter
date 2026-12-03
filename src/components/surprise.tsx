"use client";

import { useState } from "react";
import { formatMoney, timeAgo } from "@/lib/format";
import type { ExploreLead } from "@/lib/providers/serpapi";
import type { PhotoLead } from "@/lib/destinations/photo-types";
import { DEPTHS, LENGTHS, WINDOWS } from "@/lib/surprise";
import { CABINS } from "@/lib/types";
import { AirportPicker, resolvePlace, useAirportIndex } from "./airport-picker";
import { LeadCard } from "./discovery";
import { Icon } from "./icons";
import { btn, input } from "./ui";

const label = "mb-1 block text-xs font-semibold uppercase tracking-wide text-muted";

/** Only the departure is required; everything else starts at a visible, editable default. */
export function SurpriseForm({ initial }: { initial: Record<string, string | undefined> }) {
  const { idx, failed } = useAirportIndex();
  const [origin, setOrigin] = useState((initial.origin ?? "").toUpperCase());
  const [error, setError] = useState(initial.originError);
  return (
    <form
      action="/surprise"
      method="get"
      className="grid min-w-0 gap-3"
      onSubmit={(e) => {
        if (!origin) {
          e.preventDefault();
          setError("Choose where you're flying from");
        }
      }}
    >
      <input type="hidden" name="origin" value={origin} />
      {initial.currency && <input type="hidden" name="currency" value={initial.currency} />}
      {initial.market && <input type="hidden" name="market" value={initial.market} />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto] lg:items-end">
        <div className="sm:col-span-2 lg:col-span-1">
          <label htmlFor="s-origin" className={label}>From</label>
          <AirportPicker
            key={origin}
            id="s-origin"
            label="From"
            place={origin ? resolvePlace(idx, origin) : null}
            onChange={(p) => {
              setOrigin(p.code);
              setError(undefined);
            }}
            idx={idx}
            failed={failed}
            error={error}
            placeholder="Your home airport or city"
          />
          {error && <p id="s-origin-error" className="mt-1 text-sm text-red-700 dark:text-red-400">{error}</p>}
        </div>
        <div>
          <label htmlFor="s-window" className={label}>When</label>
          <select id="s-window" name="window" defaultValue={initial.window ?? "30"} className={`${input} min-h-14`}>
            {Object.entries(WINDOWS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="s-length" className={label}>Trip length</label>
          <select id="s-length" name="length" defaultValue={initial.length ?? "week"} className={`${input} min-h-14`}>
            {Object.entries(LENGTHS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="s-budget" className={label}>Max budget (party)</label>
          <input id="s-budget" name="maxPrice" type="number" min={1} inputMode="numeric" placeholder="No limit" defaultValue={initial.maxPrice ?? ""} className={`${input} min-h-14`} />
        </div>
        <button type="submit" className={`${btn.primary} min-h-14 text-base sm:col-span-2 lg:col-span-1 lg:px-6`}>
          <Icon name="globe" className="size-5" /> Hunt the world
        </button>
      </div>
      <details className="text-sm" open={Boolean(initial.adults && initial.adults !== "1") || initial.oneWay === "1" || (initial.cabin && initial.cabin !== "economy") || initial.direct === "1" || Boolean(initial.depth && initial.depth !== "quick")}>
        <summary className="min-h-11 cursor-pointer py-2 text-muted">More options: travellers, cabin, one way, hunt depth</summary>
        <div className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="s-adults" className={label}>Travellers</label>
            <input id="s-adults" name="adults" type="number" min={1} max={9} inputMode="numeric" defaultValue={initial.adults ?? "1"} className={input} />
          </div>
          <div>
            <label htmlFor="s-cabin" className={label}>Cabin</label>
            <select id="s-cabin" name="cabin" defaultValue={initial.cabin ?? "economy"} className={input}>
              {CABINS.map((c) => <option key={c} value={c}>{c.replace("_", " ").replace(/^\w/, (x) => x.toUpperCase())}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="s-depth" className={label}>Hunt depth</label>
            <select id="s-depth" name="depth" defaultValue={initial.depth ?? "quick"} className={input}>
              {Object.entries(DEPTHS).map(([k, v]) => <option key={k} value={k}>{v.label} · up to {v.months} search{v.months > 1 ? "es" : ""}</option>)}
            </select>
          </div>
          <label className="flex min-h-11 items-center gap-2 self-end">
            <input type="checkbox" name="oneWay" value="1" defaultChecked={initial.oneWay === "1"} className="size-4 accent-accent" /> One way
          </label>
          <label className="flex min-h-11 items-center gap-2 self-end">
            <input type="checkbox" name="direct" value="1" defaultChecked={initial.direct === "1"} className="size-4 accent-accent" /> Nonstop only
          </label>
        </div>
      </details>
    </form>
  );
}

type View = "all" | "domestic" | "international";

/** Results strictly cheapest first. Views only filter; they never reorder. */
export function SurpriseResults({ leads, homeCountry, adults, searchBase, sample }: {
  leads: PhotoLead[]; homeCountry?: string; adults: number; searchBase: Record<string, string>; sample: boolean;
}) {
  const [view, setView] = useState<View>("all");
  const shown = leads.filter((l) => view === "all" || (view === "domestic") === (l.country === homeCountry));
  const href = (l: ExploreLead) =>
    `/search?${new URLSearchParams({ ...searchBase, to: l.destination, dateMode: "exact", depart: l.departDate, ...(l.returnDate ? { return: l.returnDate } : { oneWay: "1" }) })}`;
  const extra = (l: ExploreLead) => (
    <p className="text-xs text-muted">
      {adults > 1 && <>{formatMoney(l.price / adults, l.currency)} per person avg · </>}
      {l.returnDate && <>{Math.round((Date.parse(l.returnDate) - Date.parse(l.departDate)) / 86_400_000)} nights · </>}
      {sample ? "Sample data, not a real fare" : `Google price${l.seenAt ? ` seen ${timeAgo(l.seenAt)}` : ""} · not checked yet`}
    </p>
  );
  const [first, ...rest] = shown;
  return (
    <section aria-labelledby="sr-h" className="grid gap-4" data-testid="surprise-results">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="sr-h" className="sr-only">Cheapest destinations</h2>
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
          {([["all", "Cheapest worldwide"], ["domestic", "Cheapest domestic"], ["international", "Cheapest international"]] as const).map(([v, t]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm font-medium ${view === v ? "border-accent bg-accent-soft text-accent-strong" : "border-line text-muted hover:border-accent hover:text-ink"}`}>
              {t}
            </button>
          ))}
        </div>
      </div>
      {first ? (
        // One ordered list so assistive tech announces the true rank; the headings sit visually around item 1.
        <ol aria-label={`${shown.length} destinations, cheapest first`} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <li className="grid gap-2 sm:col-span-2 lg:col-span-3">
            <h3 className="font-display text-2xl font-bold italic">Your cheapest escape</h3>
            <ul>
              <LeadCard l={first} href={href(first)} adults={adults} hero>
                <p className="text-xs font-semibold uppercase tracking-wide text-accent-strong">#1 of {shown.length} by price</p>
                {extra(first)}
              </LeadCard>
            </ul>
            {rest.length > 0 && <h3 className="mt-2 text-xl font-bold">More ways to get away</h3>}
          </li>
          {rest.map((l) => (
            <LeadCard key={l.destination} l={l} href={href(l)} adults={adults}>{extra(l)}</LeadCard>
          ))}
        </ol>
      ) : (
        <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          {leads.length ? `No ${view} destinations in these results.` : "No destinations matched. Try a longer window, another trip length or a higher budget."}
        </p>
      )}
      <p className="text-xs text-muted">
        Prices are recently observed Google Flights Explore party amounts for the dates shown, in your currency. Their tax, fee, baggage and fare-rule composition is not independently confirmed.
        They are discovery leads, not checked fares: open one to run an exact live search and verify the final total and terms with the airline before booking.
      </p>
    </section>
  );
}
