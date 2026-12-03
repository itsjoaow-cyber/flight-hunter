import type { ConnectionProtection, DataKind, Deal, PriceEvidence } from "@/lib/types";

export const DATA_KIND_ORDER: DataKind[] = ["live", "cached", "test", "sample"];
export const PRICE_EVIDENCE_ORDER: PriceEvidence[] = ["current_quote", "observed_price", "unverified"];

export function connectionProtectionOf(deal: Deal): ConnectionProtection {
  return deal.connectionProtection ?? "unknown";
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

function connectionRisk(deal: Deal): number {
  if (deal.stops === 0 || connectionProtectionOf(deal) === "protected") return 0;
  return connectionProtectionOf(deal) === "unknown" ? 1 : 2;
}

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
  items: T[];
}

/**
 * Splits results into groups that can honestly be compared: same data kind and same currency
 * (we never convert prices, and a sandbox or cached price is not comparable to a live offer).
 * Groups are ordered live → cached → sandbox → sample, then by currency; `compare` orders items
 * inside each group only. Confirmed current quotes always precede observed or unverified prices,
 * so an unverified lead cannot win a trusted-price highlight.
 */
export function groupComparable<T extends { deal: Deal }>(items: T[], compare: (a: Deal, b: Deal) => number): ComparableGroup<T>[] {
  const groups = new Map<string, ComparableGroup<T>>();
  for (const item of items) {
    const { dataKind, currency } = item.deal;
    const key = `${dataKind}|${currency}`;
    const g = groups.get(key) ?? { key, dataKind, currency, items: [] };
    g.items.push(item);
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) => DATA_KIND_ORDER.indexOf(a.dataKind) - DATA_KIND_ORDER.indexOf(b.dataKind) || a.currency.localeCompare(b.currency))
    .map((g) => ({
      ...g,
      items: [...g.items].sort((a, b) => {
        const evidence = PRICE_EVIDENCE_ORDER.indexOf(priceEvidenceOf(a.deal)) - PRICE_EVIDENCE_ORDER.indexOf(priceEvidenceOf(b.deal));
        return evidence || connectionRisk(a.deal) - connectionRisk(b.deal) || compare(a.deal, b.deal);
      }),
    }));
}
