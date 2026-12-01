import type { DataKind, Deal } from "@/lib/types";

export const DATA_KIND_ORDER: DataKind[] = ["live", "cached", "test", "sample"];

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
 * inside each group only.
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
    .map((g) => ({ ...g, items: [...g.items].sort((a, b) => compare(a.deal, b.deal)) }));
}
