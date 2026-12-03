import { airports } from "@/lib/airports/server";
import { datePairs } from "@/lib/search/schema";
import type { Deal } from "@/lib/types";
import { googleFlightsUrl, type FlightProvider } from "./types";

const ANYWHERE = ["BCN", "FCO", "CDG", "AMS", "JFK", "RAK", "KEF", "ATH", "MAD", "BER", "IST", "DXB"];
const CARRIERS = ["Sample Air", "Demo Airways", "Example Jet", "Placeholder Atlantic"];
const RATE: Record<string, number> = { EUR: 1, USD: 1.08, GBP: 0.85 };

/** Deterministic PRNG so the same demo search returns the same sample fares. */
function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const CABIN_MULT = { economy: 1, premium_economy: 1.7, business: 3.6, first: 6 };

/** Sample data only. Every deal is labelled "sample" and must never be shown as a real fare. */
export const demoProvider: FlightProvider = {
  id: "demo",
  name: "Demo data",
  kind: "demo",
  supportsAnywhere: true,
  economyOnly: false,
  configured: () => true,

  async search(input) {
    // Metro codes expand to their real airports so sample results always name an actual airport.
    const origins = airports.area(input.origin);
    const dests = input.destinations[0] === "ANY" ? ANYWHERE.filter((d) => !origins.includes(d)) : input.destinations.flatMap((d) => airports.area(d));
    const fetchedAt = new Date().toISOString();
    const deals: Deal[] = [];
    const pairsPerRoute = origins.length * dests.length > 6 ? 2 : 6;
    for (const origin of origins)
    for (const destination of dests) {
      for (const { depart, ret } of datePairs(input, pairsPerRoute)) {
        const r = rng(`${origin}${destination}${depart}${ret}`);
        const base = 60 + r() * 380;
        for (let i = 0; i < 3; i++) {
          // Occasionally produce an outlier low fare so the notable-fare logic has something to find.
          const outlier = r() < 0.12 ? 0.45 : 1;
          const stops = input.directOnly ? 0 : Math.floor(r() * 3);
          const perAdult = base * (0.75 + r() * 0.6) * outlier * CABIN_MULT[input.cabin] * (ret ? 1.8 : 1);
          deals.push({
            id: `demo:${origin}-${destination}-${depart}-${ret ?? ""}-${i}`,
            provider: "demo",
            providerName: "Demo data",
            dataKind: "sample",
            priceEvidence: "current_quote",
            priceCoverage: "unknown",
            connectionProtection: "unknown",
            origin,
            destination,
            departDate: depart,
            returnDate: ret,
            priceTotal: Math.round(perAdult * input.adults * RATE[input.currency]),
            priceIsEstimate: false,
            currency: input.currency,
            adults: input.adults,
            cabin: input.cabin,
            stops,
            durationMinutes: Math.round((90 + r() * 600 + stops * 110) * (ret ? 2 : 1)),
            carrier: CARRIERS[Math.floor(r() * CARRIERS.length)],
            fetchedAt,
            bookingUrl: googleFlightsUrl(origin, destination, depart, ret),
            bookingLabel: "Search real fares on Google Flights",
          });
        }
      }
    }
    return deals;
  },
};
