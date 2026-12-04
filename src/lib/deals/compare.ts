import type { ConnectionProtection, DataKind, Deal, PriceCoverage, PriceEvidence } from "@/lib/types";

export const DATA_KIND_ORDER: DataKind[] = ["live", "cached", "test", "sample"];
export const PRICE_COVERAGE_ORDER: PriceCoverage[] = ["all_in", "fare_only", "unknown"];
export function connectionProtectionOf(deal: Deal): ConnectionProtection {
  return deal.connectionProtection ?? "unknown";
}

export type ConnectionProtectionScope = "nonstop" | ConnectionProtection;

/** Comparable connection risk: nonstop needs no protection; connecting trips require explicit provider evidence. */
export function connectionProtectionScopeOf(deal: Deal): ConnectionProtectionScope {
  return deal.stops === 0 ? "nonstop" : connectionProtectionOf(deal);
}

export function hasProtectedConnectionEvidence(deal: Deal): boolean {
  return deal.stops === 0 || connectionProtectionOf(deal) === "protected";
}

export function connectionProtectionLabel(deal: Deal): string | null {
  if (deal.stops === 0) return null;
  if (connectionProtectionOf(deal) === "protected") return "Protected connection";
  if (connectionProtectionOf(deal) === "self_transfer") return "Self-transfer · separate tickets";
  return "Connection protection unknown";
}

export function priceCoverageOf(deal: Deal): PriceCoverage {
  return deal.priceCoverage ?? "unknown";
}

export const PRICE_COVERAGE_LABEL: Record<PriceCoverage, string> = {
  all_in: "All-in totals",
  fare_only: "Fare prices · bags may cost extra",
  unknown: "Price coverage unknown",
};

export function priceEvidenceOf(deal: Deal): PriceEvidence {
  return deal.priceEvidence ?? "unverified";
}

export function isCurrentQuote(deal: Deal): boolean {
  return priceEvidenceOf(deal) === "current_quote";
}

/** Confirmed current, observed, sandbox or sample amounts may compare only inside their honest data-kind group. */
export function hasPriceEvidence(deal: Deal): boolean {
  return priceEvidenceOf(deal) !== "unverified";
}

/** Public-fare fallback may stop only after at least one provider-confirmed current quote. */
export function hasCurrentQuote(deals: Deal[]): boolean {
  return deals.some(isCurrentQuote);
}

export const DATA_KIND_HEADING: Record<DataKind, string> = {
  live: "Live offers",
  cached: "Cached prices",
  test: "Sandbox offers, not real prices",
  sample: "Sample data, not real fares",
};

export interface ComparableGroup<T> {
  key: string;
  dataKind: DataKind;
  currency: string;
  priceCoverage: PriceCoverage;
  items: T[];
}

/**
 * Splits results into groups that can honestly be compared: same data kind, currency and price coverage
 * (we never convert prices or compare fare-only amounts with all-in totals).
 * Groups are ordered live → cached → sandbox → sample, then by currency and price coverage; `compare` orders items
 * inside each group only. Evidence never silently overrides the user's selected sort;
 * callers must filter evidence before assigning trusted highlights or ribbons.
 */
export function groupComparable<T extends { deal: Deal }>(items: T[], compare: (a: Deal, b: Deal) => number): ComparableGroup<T>[] {
  const groups = new Map<string, ComparableGroup<T>>();
  for (const item of items) {
    const { dataKind, currency } = item.deal;
    const priceCoverage = priceCoverageOf(item.deal);
    const key = `${dataKind}|${currency}|${priceCoverage}`;
    const g = groups.get(key) ?? { key, dataKind, currency, priceCoverage, items: [] };
    g.items.push(item);
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) =>
      DATA_KIND_ORDER.indexOf(a.dataKind) - DATA_KIND_ORDER.indexOf(b.dataKind) ||
      a.currency.localeCompare(b.currency) ||
      PRICE_COVERAGE_ORDER.indexOf(a.priceCoverage) - PRICE_COVERAGE_ORDER.indexOf(b.priceCoverage)
    )
    .map((g) => ({
      ...g,
      items: [...g.items].sort((a, b) => compare(a.deal, b.deal)),
    }));
}
