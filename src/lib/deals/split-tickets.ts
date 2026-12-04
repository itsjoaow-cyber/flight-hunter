import type { Deal, PriceCoverage, SearchInput } from "@/lib/types";
import { connectionProtectionScopeOf, isCurrentQuote, priceCoverageOf } from "./compare";

/** One leg priced as its own one-way ticket. */
export interface SplitLeg { price: number; carrier?: string; flights: string[]; departDate: string; departTime?: string; origin: string; destination: string; stops: number }
export interface SplitResult {
  roundTrip: number;
  currency: string;
  /** Scope shared by every amount in a numeric comparison. Unknown scope never reaches a comparison. */
  priceCoverage?: PriceCoverage;
  out?: SplitLeg;
  back?: SplitLeg;
  /** Sum of the two one-way tickets, when both comparable legs were found. */
  total?: number;
  /** Round trip minus the two one-ways; positive means two one-ways are cheaper. */
  difference?: number;
  /** Outbound and return sold by different airlines. */
  mixedAirlines?: boolean;
  /** The outbound ticket is the same flights as this round trip's outbound. */
  sameOutbound?: boolean;
  why?: string;
}

/** The two one-way searches that reproduce a round trip on the same airports, dates, party and cabin. */
export function oneWayInputs(d: Deal): [SearchInput, SearchInput] | null {
  if (!d.returnDate) return null;
  const base = { dateMode: "exact" as const, oneWay: true, adults: d.adults, cabin: d.cabin, currency: d.currency as SearchInput["currency"], market: d.market, directOnly: d.stops === 0 };
  return [
    { ...base, origin: d.origin, destinations: [d.destination], departDate: d.departDate },
    { ...base, origin: d.returnOrigin ?? d.destination, destinations: [d.returnDestination ?? d.origin], departDate: d.returnDate },
  ];
}

const leg = (d: Deal): SplitLeg => ({ price: d.priceTotal, carrier: d.carrier, flights: d.flightNumbers ?? [], departDate: d.departDate, departTime: d.departTime, origin: d.origin, destination: d.destination, stops: d.stops });

/**
 * Compares a current round-trip quote with current one-way quotes for each exact leg. Every amount
 * must have the same explicit price coverage and connection-risk scope. These remain search quotes,
 * not seller-confirmed checkout totals, so the caller must say so.
 */
export function compareSplit(roundTrip: Deal, outs: Deal[], backs: Deal[]): SplitResult {
  const result: SplitResult = { roundTrip: roundTrip.priceTotal, currency: roundTrip.currency };
  if (!isCurrentQuote(roundTrip)) return { ...result, why: "This round-trip price is not a current quote" };
  const priceCoverage = priceCoverageOf(roundTrip);
  if (priceCoverage === "unknown") return { ...result, why: "This round-trip price coverage is unknown" };

  const risk = connectionProtectionScopeOf(roundTrip);
  const sameEvidence = (d: Deal) =>
    d.dataKind === "live" &&
    isCurrentQuote(d) &&
    priceCoverageOf(d) === priceCoverage &&
    connectionProtectionScopeOf(d) === risk &&
    d.currency === roundTrip.currency &&
    (d.market ?? "us") === (roundTrip.market ?? "us") &&
    d.adults === roundTrip.adults &&
    d.cabin === roundTrip.cabin &&
    !d.returnDate &&
    d.stops <= roundTrip.stops;

  const sameOutbound = (d: Deal) =>
    sameEvidence(d) &&
    d.origin === roundTrip.origin &&
    d.destination === roundTrip.destination &&
    d.departDate === roundTrip.departDate;
  const sameReturn = (d: Deal) =>
    sameEvidence(d) &&
    d.origin === (roundTrip.returnOrigin ?? roundTrip.destination) &&
    d.destination === (roundTrip.returnDestination ?? roundTrip.origin) &&
    d.departDate === roundTrip.returnDate;
  const cheapest = (list: Deal[], comparable: (d: Deal) => boolean) =>
    list.filter(comparable).sort((a, b) => a.priceTotal - b.priceTotal)[0];

  // The round-trip price belongs to this card's outbound flights, so price those same flights one-way when offered.
  const key = (d: Deal) => (d.flightNumbers ?? []).join("+");
  const matched = roundTrip.flightNumbers?.length
    ? outs.filter((d) => sameOutbound(d) && key(d) === key(roundTrip)).sort((a, b) => a.priceTotal - b.priceTotal)[0]
    : undefined;
  const [o, b] = [matched ?? cheapest(outs, sameOutbound), cheapest(backs, sameReturn)];
  const comparable = { ...result, priceCoverage };
  if (!o || !b)
    return {
      ...comparable,
      why: !o && !b
        ? "No comparable one-way fares were found for either leg"
        : `No comparable one-way fare was found for the ${!o ? "outbound" : "return"}`,
    };

  const total = o.priceTotal + b.priceTotal;
  return { ...comparable, out: leg(o), back: leg(b), total, difference: roundTrip.priceTotal - total, mixedAirlines: Boolean(o.carrier && b.carrier && o.carrier !== b.carrier), sameOutbound: Boolean(matched) };
}
