import { formatMoney } from "@/lib/format";
import type { Deal, PriceInsights } from "@/lib/types";

/** Insights older than this are not shown (the search cache keeps results for 5 minutes). */
const MAX_AGE_MS = 15 * 60_000;

/**
 * Google's price insight for this search, or null. Shown only for live SerpApi results in the
 * search currency, fetched recently, and only when every such result comes from one searched
 * date pair with one insight (several searches could disagree). Never sample or cached data.
 */
export function priceInsightFor(deals: Deal[], currency: string, demo: boolean, now = Date.now()): PriceInsights | null {
  if (demo) return null;
  const found = new Map<string, PriceInsights>();
  for (const d of deals) {
    const i = d.priceInsights;
    if (!i || d.provider !== "serpapi" || d.dataKind !== "live" || i.source !== "google_flights" || i.currency !== currency) continue;
    const age = now - Date.parse(d.fetchedAt);
    if (!(age >= 0 && age <= MAX_AGE_MS)) continue;
    found.set(JSON.stringify([d.departDate, d.returnDate ?? "", i]), i);
  }
  return found.size === 1 ? [...found.values()][0] : null;
}

export function PriceInsight({ deals, currency, demo, now }: { deals: Deal[]; currency: string; demo: boolean; now?: number }) {
  const insight = priceInsightFor(deals, currency, demo, now);
  if (!insight) return null;
  const range = insight.typicalRange && `${formatMoney(insight.typicalRange[0], currency)}–${formatMoney(insight.typicalRange[1], currency)}`;
  const text = insight.priceLevel
    ? `Google rates prices for this trip as ${insight.priceLevel}${range ? ` · typical ${range}` : ""}`
    : `Google Flights: typical prices for this trip ${range}`;
  return (
    <p className="inline-flex w-fit items-center rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted"
      title="Price insight from Google Flights for these dates. It is Google's rating, not a NIP Hunter price comparison.">
      {text}
    </p>
  );
}
