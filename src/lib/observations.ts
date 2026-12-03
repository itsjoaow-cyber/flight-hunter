import "server-only";
import { DATA_KIND_ORDER, PRICE_COVERAGE_ORDER, hasPriceEvidence, priceCoverageOf } from "@/lib/deals/compare";
import type { Observation } from "@/lib/deals/date-matrix";
import type { Deal, SearchInput } from "@/lib/types";

/**
 * Cheapest fare actually returned per exact-date trip, so the date matrix can show what was already seen
 * without spending a search. Observations are labelled with their age and never presented as bookable.
 * shortcut: per-process memory, lost on restart; persist to Supabase/.data when price history needs it.
 */
const TTL_MS = 12 * 60 * 60_000;
const MAX = 5000;
const g = globalThis as unknown as { __fhObs?: Map<string, Observation> };
const store = (g.__fhObs ??= new Map());

/** Everything that changes the price, with the dates last so callers can vary them. */
export function obsKey(input: Pick<SearchInput, "origin" | "destinations" | "adults" | "cabin" | "currency" | "market" | "directOnly">, depart: string, ret?: string): string {
  return [input.origin, input.destinations.join(","), input.adults, input.cabin, input.currency, input.market ?? "us", input.directOnly ? 1 : 0, depart, ret ?? ""].join("|");
}

/** Called for complete exact-date, single-destination searches after airport/nonstop filtering (before the budget filter). */
export function recordObservation(input: SearchInput, deals: Deal[], demo: boolean, sources: string[], now = new Date()): void {
  const searched = [...sources].sort().join(",");
  if (input.dateMode !== "exact" || input.destinations.length !== 1 || input.destinations[0] === "ANY") return;
  const matching = deals.filter((d) => d.departDate === input.departDate && (d.returnDate ?? undefined) === (input.returnDate ?? undefined) && !d.priceIsEstimate && hasPriceEvidence(d));
  let obs: Observation | null = null;
  for (const priceCoverage of PRICE_COVERAGE_ORDER) {
    const sameScope = matching.filter((d) => priceCoverageOf(d) === priceCoverage && d.currency === input.currency);
    if (!sameScope.length) continue;
    for (const kind of DATA_KIND_ORDER) {
      const comparable = sameScope.filter((d) => d.dataKind === kind);
      if (!comparable.length) continue;
      const best = comparable.reduce((a, b) => (b.priceTotal < a.priceTotal ? b : a));
      // Cached sources report when they saw the price; that, not our fetch time, is its age.
      obs = {
        price: best.priceTotal,
        currency: best.currency,
        dataKind: kind,
        priceCoverage,
        observedAt: best.observedAt ?? best.fetchedAt,
        sources: searched,
      };
      break;
    }
    if (obs) break;
  }
  // "No flights" only for a complete search (the caller skips partial ones) that returned nothing at all.
  if (!obs && !deals.length)
    obs = { price: 0, currency: input.currency, dataKind: demo ? "sample" : "live", priceCoverage: "unknown", observedAt: now.toISOString(), none: true, sources: searched };
  if (!obs) return;
  const key = obsKey(input, input.departDate!, input.returnDate);
  store.delete(key); // re-insert so the oldest entries are evicted first
  store.set(key, obs);
  if (store.size > MAX) store.delete(store.keys().next().value!);
}

export function getObservation(key: string, now = Date.now()): Observation | undefined {
  const o = store.get(key);
  if (o && now - Date.parse(o.observedAt) > TTL_MS) {
    store.delete(key);
    return undefined;
  }
  return o;
}
