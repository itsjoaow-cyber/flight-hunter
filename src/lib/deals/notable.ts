import type { Deal } from "@/lib/types";
import { connectionProtectionScopeOf, hasPriceEvidence, priceCoverageOf, priceEvidenceOf } from "./compare";

export const MIN_SAMPLE = 5;
export const NOTABLE_THRESHOLD = 0.15;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Flags fares that are clearly below comparable fares *in the same result set*.
 * Comparable = same route, trip type, currency, market, party size, data kind, cabin, price evidence,
 * price coverage, and connection-risk scope. With fewer than MIN_SAMPLE comparable fares there is no trustworthy
 * baseline, so no claim is made at all. This is not a historical-price claim and the UI must say so.
 */
export function annotateNotable(deals: Deal[]): Deal[] {
  const groups = new Map<string, Deal[]>();
  for (const d of deals) {
    if (!hasPriceEvidence(d)) continue;
    const k = [
      d.origin,
      d.destination,
      d.departDate,
      d.returnDate ?? "ow",
      d.currency,
      d.market ?? "us",
      d.adults,
      d.dataKind,
      d.cabin,
      priceEvidenceOf(d),
      priceCoverageOf(d),
      connectionProtectionScopeOf(d),
    ].join("|");
    groups.set(k, [...(groups.get(k) ?? []), d]);
  }
  const notable = new Map<string, Deal["notable"]>();
  for (const g of groups.values()) {
    if (g.length < MIN_SAMPLE) continue;
    const m = median(g.map((d) => d.priceTotal));
    for (const d of g) {
      const below = (m - d.priceTotal) / m;
      if (below >= NOTABLE_THRESHOLD)
        notable.set(d.id, {
          percentBelow: Math.round(below * 100),
          baselineMedian: Math.round(m),
          sampleSize: g.length,
          basis: `${g.length} ${d.returnDate ? "round-trip" : "one-way"} ${d.origin}→${d.destination} fares for ${d.adults} traveller${d.adults === 1 ? "" : "s"} with matching market, price, and connection evidence returned by this search`,
        });
    }
  }
  return deals.map((d) => (notable.has(d.id) ? { ...d, notable: notable.get(d.id) } : { ...d, notable: undefined }));
}
