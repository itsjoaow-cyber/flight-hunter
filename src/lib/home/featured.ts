import "server-only";
import { airports } from "@/lib/airports/server";
import { activeProviders, runSearch } from "@/lib/providers";
import { parseSearch } from "@/lib/search/schema";
import type { Deal } from "@/lib/types";

/** The route the desktop home showcases (Figma 2:2 shows New York to Lisbon). */
export const FEATURED_ROUTE = { origin: "NYC", to: "LIS" } as const;

export type CalendarDay = { date: string; price?: number };

export type FeaturedTrip = {
  /** Query for "Search this trip": the same route, a flexible 31-day window from 30 days out, a 7-night stay, 2 adults. */
  query: URLSearchParams;
  from: { code: string; city: string };
  to: { code: string; city: string };
  windowStart: string;
  windowEnd: string;
  /**
   * Sample fares from the demo provider, present only when no real flight source is configured. Each carries
   * `dataKind: "sample"`. With real sources configured the home makes no provider call (quota) and this is null.
   */
  sample: { deals: Deal[]; days: CalendarDay[]; currency: string } | null;
};

const day = (now: Date, n: number) => new Date(now.getTime() + n * 86_400_000).toISOString().slice(0, 10);

export function featuredQuery(now = new Date()): URLSearchParams {
  return new URLSearchParams({
    origin: FEATURED_ROUTE.origin, to: FEATURED_ROUTE.to, dateMode: "flexible",
    from: day(now, 30), until: day(now, 60), tripMin: "7", tripMax: "7", adults: "2", currency: "USD",
  });
}

/** Lowest fare per departure day across the window. Days without a fare keep `price` undefined: nothing is interpolated. */
export function lowestByDay(deals: Deal[], start: string, end: string): CalendarDay[] {
  const best = new Map<string, number>();
  for (const d of deals) if (!best.has(d.departDate) || d.priceTotal < best.get(d.departDate)!) best.set(d.departDate, d.priceTotal);
  const days: CalendarDay[] = [];
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += 86_400_000) {
    const date = new Date(t).toISOString().slice(0, 10);
    days.push({ date, price: best.get(date) });
  }
  return days;
}

export async function featuredTrip(now = new Date()): Promise<FeaturedTrip> {
  const query = featuredQuery(now);
  const place = (code: string) => ({ code, city: airports.get(code)?.city ?? code });
  const base = { query, from: place(FEATURED_ROUTE.origin), to: place(FEATURED_ROUTE.to), windowStart: query.get("from")!, windowEnd: query.get("until")! };
  if (!activeProviders().demo) return { ...base, sample: null };
  const parsed = parseSearch(Object.fromEntries(query), now, airports);
  if (!parsed.ok) return { ...base, sample: null };
  // An empty provider list means the demo provider only, and it never records a price observation.
  const outcome = await runSearch(parsed.value, []);
  const deals = outcome.deals.filter((d) => d.dataKind === "sample");
  return { ...base, sample: { deals, days: lowestByDay(deals, base.windowStart, base.windowEnd), currency: parsed.value.currency } };
}
