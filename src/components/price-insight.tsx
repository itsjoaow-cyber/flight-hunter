import { formatMoney } from "@/lib/format";
import type { Deal, PriceInsights } from "@/lib/types";

/** Insights older than this are not shown (the search cache keeps results for 5 minutes). */
const MAX_AGE_MS = 15 * 60_000;

/**
 * Google's price insight for this search, or null. A SerpApi insight describes one searched route
 * and date pair, so it is shown only when every live SerpApi result shares one
 * origin/destination/dates (counting results without an insight too), that pair has one insight
 * in the search currency, and it was fetched recently. Never for sample or cached data.
 */
export function priceInsightFor(deals: Deal[], currency: string, demo: boolean, now = Date.now()): PriceInsights | null {
  if (demo) return null;
  const live = deals.filter((d) => d.provider === "serpapi" && d.dataKind === "live");
  const pairs = new Set(live.map((d) => [d.origin, d.destination, d.departDate, d.returnDate ?? ""].join("|")));
  if (pairs.size !== 1) return null;
  const withInsight = live.filter((d) => d.priceInsights);
  const distinct = new Set(withInsight.map((d) => JSON.stringify(d.priceInsights)));
  if (distinct.size !== 1) return null;
  const insight = withInsight[0].priceInsights!;
  if (insight.source !== "google_flights" || insight.currency !== currency || (!insight.priceLevel && !insight.typicalRange)) return null;
  const fresh = withInsight.every((d) => {
    const age = now - Date.parse(d.fetchedAt);
    return age >= 0 && age <= MAX_AGE_MS;
  });
  return fresh ? insight : null;
}

/** Insights are display-only: they never go into a signed deal token or a saved deal. */
export function withoutPriceInsights(deal: Deal): Deal {
  const { priceInsights: _omit, ...rest } = deal;
  void _omit;
  return rest;
}

export function PriceInsight({ deals, currency, demo, now }: { deals: Deal[]; currency: string; demo: boolean; now?: number }) {
  const insight = priceInsightFor(deals, currency, demo, now);
  if (!insight) return null;
  const range = insight.typicalRange && `${formatMoney(insight.typicalRange[0], currency)}–${formatMoney(insight.typicalRange[1], currency)}`;
  const text = insight.priceLevel
    ? `Google rates prices for this trip as ${insight.priceLevel}${range ? ` · typical ${range}` : ""}`
    : range ? `Google Flights: typical prices for this trip ${range}` : null;
  if (!text) return null;
  return (
    <p className="inline-flex w-fit items-center rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted"
      title="Price insight from Google Flights for these dates. It is Google's rating, not a NIP Hunter price comparison.">
      {text}
    </p>
  );
}
