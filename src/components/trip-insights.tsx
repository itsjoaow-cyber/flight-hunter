"use client";

import { DATA_KIND_HEADING } from "@/lib/deals/compare";
import { airportComparison, priceCalendar, type PriceBand } from "@/lib/deals/insights";
import { formatMoney } from "@/lib/format";
import type { DataKind, Deal } from "@/lib/types";

const BAND: Record<PriceBand, { cls: string; word: string }> = {
  low: { cls: "bg-success/15 text-emerald-300 border-success/40", word: "cheapest third" },
  mid: { cls: "bg-accent-soft text-accent-strong border-accent/30", word: "middle third" },
  high: { cls: "bg-amber-500/10 text-amber-300 border-amber-500/30", word: "priciest third" },
  none: { cls: "bg-soft text-ink border-line", word: "too few days to compare" },
};
const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const utc = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const dayLabel = (s: string) => utc(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const short = (n: number, c: string) => formatMoney(n, c).replace(/\.00$/, "");

/** Month grid of the cheapest fare found per departure day in this search. */
export function PriceCalendar({ deals, kind, currency, selected, onSelect }: {
  deals: Deal[]; kind: DataKind; currency: string; selected: string; onSelect: (date: string) => void;
}) {
  const days = priceCalendar(deals);
  if (days.length < 2) return null;
  const byDate = new Map(days.map((d) => [d.date, d]));
  const months: string[] = [];
  for (let m = utc(days[0].date.slice(0, 7) + "-01"); iso(m) <= days.at(-1)!.date; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) months.push(iso(m));
  return (
    <details open className="rounded-2xl border border-line bg-surface text-sm" data-testid="price-calendar">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-4 py-2">
        <span><span className="font-semibold">Price calendar</span><span className="text-muted"> · cheapest fare per departure day</span></span>
        <span aria-hidden className="text-muted">▾</span>
      </summary>
      <div className="grid gap-4 border-t border-line p-4 sm:grid-cols-2">
        {months.map((first) => {
          const start = utc(first);
          const lead = (start.getUTCDay() + 6) % 7;
          const count = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
          return (
            <div key={first} role="group" aria-label={start.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}>
              <p className="mb-2 font-semibold">{start.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEK.map((w) => <span key={w} className="text-[11px] font-semibold text-muted">{w}</span>)}
                {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
                {Array.from({ length: count }, (_, i) => {
                  const date = `${first.slice(0, 8)}${String(i + 1).padStart(2, "0")}`;
                  const day = byDate.get(date);
                  if (!day) return <span key={date} className="grid min-h-12 place-items-center rounded-lg text-xs text-muted/50">{i + 1}</span>;
                  const on = selected === date;
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${dayLabel(date)}: from ${formatMoney(day.deal.priceTotal, currency)}, ${BAND[day.band].word}`}
                      onClick={() => onSelect(on ? "all" : date)}
                      className={`grid min-h-12 place-items-center rounded-lg border px-0.5 leading-tight transition-colors hover:brightness-125 ${BAND[day.band].cls} ${on ? "ring-2 ring-accent" : ""}`}
                    >
                      <span className="text-[11px] opacity-80">{i + 1}</span>
                      <span className="text-[11px] font-bold sm:text-xs">{short(day.deal.priceTotal, currency)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <p className="text-xs text-muted sm:col-span-2">
          {DATA_KIND_HEADING[kind]} in {currency}, total for your party. Coloured days are the cheapest fare this search returned for that departure; grey days returned no fare (not searched or none found), so they are not &ldquo;sold out&rdquo;. Tap a day to show only its fares.
        </p>
      </div>
    </details>
  );
}

/** Cheapest fare per airport pair, e.g. JFK vs EWR vs LGA for a New York search. */
export function AirportCompare({ deals, kind, currency, selected, onSelect }: {
  deals: Deal[]; kind: DataKind; currency: string; selected: string; onSelect: (route: string) => void;
}) {
  const rows = airportComparison(deals);
  // Only a like-for-like airport choice: one shared destination (or origin), not a list of different trips.
  const oneEnd = new Set(rows.map((r) => r.destination)).size === 1 || new Set(rows.map((r) => r.origin)).size === 1;
  if (rows.length < 2 || !oneEnd) return null;
  return (
    <details open className="rounded-2xl border border-line bg-surface text-sm" data-testid="airport-compare">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-4 py-2">
        <span><span className="font-semibold">Nearby airports</span><span className="text-muted"> · {rows.length} airport pairs in this search</span></span>
        <span aria-hidden className="text-muted">▾</span>
      </summary>
      <ul className="grid gap-1 border-t border-line p-2">
        {rows.map((r, i) => {
          const on = selected === r.route;
          return (
            <li key={r.route}>
              <button type="button" aria-pressed={on} onClick={() => onSelect(on ? "all" : r.route)} className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-soft ${on ? "bg-accent-soft" : ""}`}>
                <span className="font-mono font-semibold">{r.origin} → {r.destination}</span>
                {i === 0 && <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">Cheapest found</span>}
                <span className="ml-auto text-right">
                  <span className="font-semibold">{formatMoney(r.deal.priceTotal, currency)}</span>
                  {r.diff > 0 && <span className="block text-xs text-muted">+{formatMoney(r.diff, currency)}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="border-t border-line px-4 py-2 text-xs text-muted">{DATA_KIND_HEADING[kind]} in {currency}: cheapest fare this search returned per airport pair. It does not include getting to or from the airport, so a cheaper airport is not always the better trip.</p>
    </details>
  );
}
