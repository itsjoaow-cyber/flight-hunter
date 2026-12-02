import type { BookingCheck, BookingOption } from "@/lib/providers/serpapi";
import type { Deal } from "@/lib/types";

/** Same outbound flights, dates, party, cabin and currency: the only basis for a cross-market pair. */
export const itineraryKey = (d: Deal) =>
  [d.origin, d.destination, d.departDate, d.returnDate ?? "", (d.flightNumbers ?? []).join("+"), d.adults, d.cabin, d.currency].join("|");

/** Pairs search results from two markets. Deals without flight numbers can't be proven identical, so they never pair. */
export function pairMarkets(primary: Deal[], other: Deal[]) {
  const byKey = new Map<string, Deal>();
  for (const d of other) if (d.flightNumbers?.length && !byKey.has(itineraryKey(d))) byKey.set(itineraryKey(d), d);
  const paired = new Set<Deal>();
  const twins = new Map<Deal, Deal>();
  for (const d of primary) {
    const t = d.flightNumbers?.length ? byKey.get(itineraryKey(d)) : undefined;
    if (t && !paired.has(t)) {
      twins.set(d, t);
      paired.add(t);
    }
  }
  return { twins, onlyOther: other.filter((d) => !paired.has(d)), onlyPrimary: primary.filter((d) => !twins.has(d)) };
}

const policyLines = (lines: string[]) => lines.map(line => line.trim().toLowerCase().replace(/\s+/g, " ")).filter(Boolean).sort();

function policyEvidence(option: BookingOption): string | undefined {
  const baggage = policyLines(option.baggage);
  const terms = policyLines(option.terms);
  if (baggage.length && terms.length) return JSON.stringify([baggage, terms]);
}

export interface MarketRow {
  seller: string;
  fareBrand?: string;
  a?: BookingOption;
  b?: BookingOption;
  /** Both markets offer it online and report identical, non-empty baggage and fare terms. */
  comparable: boolean;
  /** Which market is cheaper for this exact fare; only set when comparable and prices differ. */
  cheaper?: "a" | "b";
  why?: string;
}

/**
 * Compares the same itinerary's airline-direct fares in two markets. A fare is only called cheaper
 * when flights, party, currency, seller, fare brand, baggage and terms all match.
 */
export function compareBookingChecks(a: BookingCheck, b: BookingCheck): { ok: false; why: string } | { ok: true; rows: MarketRow[] } {
  const legs = (c: BookingCheck) => c.segments.map((s) => `${s.flight}@${s.depart}`).join();
  if (legs(a) !== legs(b)) return { ok: false, why: "The two markets returned different flights" };
  if (a.adults !== b.adults) return { ok: false, why: "The two checks were for different party sizes" };
  if (a.currency !== b.currency) return { ok: false, why: "The two checks used different currencies" };
  const online = (c: BookingCheck) => c.options.filter((o) => o.airline && o.handoffToken);
  const rows = new Map<string, MarketRow>();
  const key = (o: BookingOption) => JSON.stringify([o.seller, o.fareBrand ?? ""]);
  for (const [side, opts] of [["a", online(a)], ["b", online(b)]] as const)
    for (const o of opts) {
      const row = rows.get(key(o)) ?? { seller: o.seller, fareBrand: o.fareBrand, comparable: false };
      // Keep the lowest price if a market lists the same seller+brand twice.
      if (!row[side] || o.price < row[side]!.price) row[side] = o;
      rows.set(key(o), row);
    }
  for (const row of rows.values()) {
    const leftPolicy = row.a && policyEvidence(row.a);
    const rightPolicy = row.b && policyEvidence(row.b);
    if (!row.a || !row.b) row.why = `Only offered online in one market`;
    else if (!row.fareBrand?.trim()) row.why = "Fare brand missing from the comparison";
    else if (!leftPolicy || !rightPolicy) row.why = "Baggage or fare terms not reported in both markets";
    else if (leftPolicy !== rightPolicy) row.why = "Baggage or fare terms differ between markets";
    else {
      row.comparable = true;
      if (row.a.price !== row.b.price) row.cheaper = row.a.price < row.b.price ? "a" : "b";
    }
  }
  const price = (r: MarketRow) => Math.min(r.a?.price ?? Infinity, r.b?.price ?? Infinity);
  return { ok: true, rows: [...rows.values()].sort((x, y) => price(x) - price(y)) };
}
