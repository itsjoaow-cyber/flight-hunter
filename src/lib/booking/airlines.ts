import type { BookingCheck, BookingOption } from "@/lib/providers/serpapi";

/**
 * Historical click-through behavior for troubleshooting. It never verifies the current itinerary.
 *
 * What an airline's Google booking link actually does, recorded only from live click-throughs.
 * - cart: lands on the airline's checkout with the quoted flights and fare already selected.
 * - search: lands on the airline's own search for the same route, dates and passengers; the traveller picks the flights again.
 * - unverified: not tested yet; promise nothing beyond "opens the airline's site".
 */
export type HandoffKind = "cart" | "search" | "unverified";
export interface AirlineHandoff {
  kind: HandoffKind;
  /** Date of the live click-through this is based on. */
  verifiedOn?: string;
  /** Airline site blocked the in-app/automated browser during testing. */
  blocksEmbedded?: boolean;
  /** Airline home page, the last-resort fallback. */
  site?: string;
}

const KNOWN: Record<string, AirlineHandoff> = {
  // aa.com Passengers page with AA 1444/616/1293/1357, Basic Economy, 2 passengers, $626.08 (see HANDOFF.md).
  american: { kind: "cart", verifiedOn: "2026-12-01", site: "https://www.aa.com" },
  // shopping.copaair.com flexible search JFK-PTY, dates and 1 adult prefilled; bot protection blocked the embedded browser.
  copa: { kind: "search", verifiedOn: "2026-12-01", blocksEmbedded: true, site: "https://www.copaair.com" },
};

/** "American", "COPA", "Copa Airlines" → known entry. Anything else, including other markets ("American (Brazil market)"), was not tested. */
export function handoffFor(seller: string): AirlineHandoff {
  if (seller.includes("(")) return { kind: "unverified" };
  const name = seller.toLowerCase().replace(/\b(airlines?|airways|air lines)\b/g, "").trim();
  return KNOWN[name] ?? { kind: "unverified" };
}

/** Plain-text trip details a traveller can paste into the airline's site if the link fails. */
export function tripSummary(c: Pick<BookingCheck, "segments" | "adults" | "currency">, o: Pick<BookingOption, "seller" | "fareBrand" | "price">): string {
  return [
    `${o.seller}${o.fareBrand ? ` · ${o.fareBrand}` : ""}`,
    ...c.segments.map((s) => `${s.flight}  ${s.from} ${s.depart} → ${s.to} ${s.arrive}`),
    `${c.adults} adult${c.adults > 1 ? "s" : ""} · quoted total ${o.price} ${c.currency}, before bags (confirm the final price with the airline)`,
  ].join("\n");
}


export interface HandoffExpectation {
  seller: string;
  segments: string[];
  adults: number;
  cabin: string;
  currency: string;
  fareBrand: string;
  price: number;
  baggage: string[];
  terms: string[];
}

export interface SellerConfirmation extends HandoffExpectation {
  confirmedAt: string;
  handoff: string;
}

const evidenceLines = (lines: string[]) =>
  lines.map(line => line.trim().toLowerCase().replace(/\s+/g, " ")).filter(Boolean).sort();

/** A provider-independent gate for future authorized seller confirmations. */
export function matchesSellerConfirmation(expected: HandoffExpectation, receipt: SellerConfirmation, now = Date.now()): boolean {
  const sameLines = (a: string[], b: string[]) =>
    JSON.stringify(evidenceLines(a)) === JSON.stringify(evidenceLines(b));
  const confirmedAt = Date.parse(receipt.confirmedAt);
  const complete = expected.segments.length > 0 && Boolean(expected.fareBrand.trim()) && expected.price > 0 &&
    evidenceLines(expected.baggage).length > 0 && evidenceLines(expected.terms).length > 0;
  const fresh = Number.isFinite(confirmedAt) && confirmedAt <= now + 30_000 && now - confirmedAt <= 120_000;
  return complete && fresh && Boolean(receipt.handoff) &&
    receipt.seller === expected.seller &&
    JSON.stringify(receipt.segments) === JSON.stringify(expected.segments) &&
    receipt.adults === expected.adults &&
    receipt.cabin === expected.cabin &&
    receipt.currency === expected.currency &&
    receipt.fareBrand === expected.fareBrand &&
    receipt.price === expected.price &&
    sameLines(receipt.baggage, expected.baggage) &&
    sameLines(receipt.terms, expected.terms);
}
