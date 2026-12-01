import type { Deal } from "@/lib/types";

/**
 * Insights derived only from fares a search already returned: no extra provider calls, no invented prices.
 * Callers pass one comparable group (same data kind and currency) so prices are never mixed.
 */

const cheapestBy = (deals: Deal[], key: (d: Deal) => string) => {
  const best = new Map<string, Deal>();
  for (const d of deals) {
    const k = key(d);
    const cur = best.get(k);
    if (!cur || d.priceTotal < cur.priceTotal) best.set(k, d);
  }
  return best;
};

export type PriceBand = "low" | "mid" | "high" | "none";
export interface CalendarDay { date: string; deal: Deal; band: PriceBand }

/** Cheapest returned fare per departure day, banded into thirds by price ("none" with under 3 days). Days with no fare are absent. */
export function priceCalendar(deals: Deal[]): CalendarDay[] {
  const days = [...cheapestBy(deals, (d) => d.departDate)].map(([date, deal]) => ({ date, deal }));
  const prices = days.map((d) => d.deal.priceTotal).sort((a, b) => a - b);
  const cut = (q: number) => prices[Math.max(0, Math.ceil(prices.length * q) - 1)];
  const [lo, hi] = [cut(1 / 3), cut(2 / 3)];
  return days
    .map(({ date, deal }) => ({ date, deal, band: (prices.length < 3 ? "none" : deal.priceTotal <= lo ? "low" : deal.priceTotal <= hi ? "mid" : "high") as PriceBand }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface AirportRow { route: string; origin: string; destination: string; deal: Deal; diff: number }

/** Cheapest returned fare per origin→destination airport pair, cheapest first, with the gap to the cheapest. */
export function airportComparison(deals: Deal[]): AirportRow[] {
  const rows = [...cheapestBy(deals, (d) => `${d.origin}-${d.destination}`)]
    .map(([route, deal]) => ({ route, origin: deal.origin, destination: deal.destination, deal }))
    .sort((a, b) => a.deal.priceTotal - b.deal.priceTotal);
  const min = rows[0]?.deal.priceTotal ?? 0;
  return rows.map((r) => ({ ...r, diff: r.deal.priceTotal - min }));
}
