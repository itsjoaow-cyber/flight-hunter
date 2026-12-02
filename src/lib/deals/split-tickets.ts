import type { Deal, SearchInput } from "@/lib/types";

/** One leg priced as its own one-way ticket. */
export interface SplitLeg { price: number; carrier?: string; flights: string[]; departDate: string; departTime?: string; origin: string; destination: string; stops: number }
export interface SplitResult {
  roundTrip: number;
  currency: string;
  out?: SplitLeg;
  back?: SplitLeg;
  /** Sum of the two one-way tickets, when both legs were found. */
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
 * Compares a round trip with the cheapest live one-way tickets for each leg (same currency, party,
 * cabin). Prices are search totals, not checked fares, so the caller must say so.
 */
export function compareSplit(roundTrip: Deal, outs: Deal[], backs: Deal[]): SplitResult {
  // Never compare against a worse trip: same currency, party and cabin, and no more stops than the round trip.
  const same = (d: Deal) => d.dataKind === "live" && d.currency === roundTrip.currency && d.adults === roundTrip.adults && d.cabin === roundTrip.cabin && !d.returnDate && d.stops <= roundTrip.stops;
  const cheapest = (list: Deal[]) => list.filter(same).sort((a, b) => a.priceTotal - b.priceTotal)[0];
  // The round-trip price belongs to this card's outbound flights, so price those same flights one-way when offered.
  const key = (d: Deal) => (d.flightNumbers ?? []).join("+");
  const matched = roundTrip.flightNumbers?.length ? outs.filter((d) => same(d) && key(d) === key(roundTrip)).sort((a, b) => a.priceTotal - b.priceTotal)[0] : undefined;
  const [o, b] = [matched ?? cheapest(outs), cheapest(backs)];
  const result: SplitResult = { roundTrip: roundTrip.priceTotal, currency: roundTrip.currency };
  if (!o || !b) return { ...result, why: !o && !b ? "No one-way fares were found for either leg" : `No one-way fare was found for the ${!o ? "outbound" : "return"}` };
  const total = o.priceTotal + b.priceTotal;
  return { ...result, out: leg(o), back: leg(b), total, difference: roundTrip.priceTotal - total, mixedAirlines: Boolean(o.carrier && b.carrier && o.carrier !== b.carrier), sameOutbound: Boolean(matched) };
}
