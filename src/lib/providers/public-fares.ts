import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Cabin, Deal, SearchInput } from "@/lib/types";
import { ProviderError, providerFetch, type FlightProvider } from "./types";

const airport = z.string().regex(/^[A-Z]{3}$/);
const localTime = z.iso.datetime({ local: true, offset: true });
const segment = z.object({
  from: airport,
  to: airport,
  depart: localTime,
  arrive: localTime,
  flight: z.string().regex(/^[A-Z0-9]{2,3} *\d{1,4}[A-Z]?$/),
});
type Segment = z.infer<typeof segment>;
const leg = z.object({
  segments: z.array(segment).min(1),
  carrier: z.string().optional(),
  minutes: z.number().nonnegative().optional(),
});
const fare = z.object({
  price: z.number().positive(),
  currency: airport,
  outbound: leg,
  inbound: leg.nullish(),
  observedAt: z.iso.datetime({ offset: true }).nullish(),
});

function normalize(raw: unknown, input: SearchInput, source: FlightProvider, fetchedAt: string, offerId: string, sandbox = false): Deal | null {
  const result = fare.safeParse(raw);
  if (!result.success) return null;
  const { outbound, inbound, observedAt, currency, price } = result.data;
  const first = outbound.segments[0];
  const last = outbound.segments.at(-1)!;
  const back = inbound?.segments[0];
  const returnDate = back?.depart.slice(0, 10);
  const departDate = first.depart.slice(0, 10);
  const connected = (items: Segment[]) => items.every((s, i) => i === 0 || items[i - 1].to === s.from);
  if (departDate !== input.departDate || returnDate !== input.returnDate || currency !== input.currency ||
      !connected(outbound.segments) || (inbound && !connected(inbound.segments))) return null;
  const stops = Math.max(outbound.segments.length, inbound?.segments.length ?? 0) - 1;
  if (input.directOnly && stops !== 0) return null;
  const identity = (s: Segment) => [s.flight.replace(/ /g, ""), s.from, s.depart.slice(0, 16), s.to, s.arrive.slice(0, 16)];
  const itinerary = [outbound.segments.map(identity), inbound?.segments.map(identity) ?? []];
  const key = JSON.stringify([itinerary, input.adults, input.cabin, currency, input.market ?? "us"]);
  return {
    id: `${source.id}:${createHash("sha256").update(JSON.stringify([key, price, offerId])).digest("hex").slice(0, 24)}`,
    searchItineraryKey: key,
    provider: source.id,
    providerName: source.name,
    dataKind: sandbox ? "test" : "cached",
    searchOnly: true,
    origin: first.from,
    destination: last.to,
    returnOrigin: back?.from,
    returnDestination: inbound?.segments.at(-1)?.to,
    departDate,
    returnDate,
    priceTotal: price,
    priceIsEstimate: false,
    currency,
    market: source.id === "ignav" ? input.market ?? "us" : undefined,
    adults: input.adults,
    cabin: input.cabin,
    stops,
    durationMinutes: outbound.minutes,
    carrier: outbound.carrier,
    flightNumbers: outbound.segments.map(s => s.flight),
    departTime: first.depart.slice(11, 16),
    arriveTime: last.arrive.slice(11, 16),
    arriveDayOffset: (Date.parse(last.arrive.slice(0, 10)) - Date.parse(departDate)) / 86_400_000 || undefined,
    fetchedAt,
    observedAt: observedAt && Date.parse(observedAt) <= Date.parse(fetchedAt) ? observedAt : undefined,
    bookingUrl: "",
    bookingLabel: "Airline checkout unavailable",
  };
}

const exactRoute = (input: SearchInput) => input.dateMode === "exact" && input.destinations.length === 1 && !!input.departDate;

async function searchJson(url: string, key: string | undefined, body: object, signal: AbortSignal, name: string) {
  const response = await providerFetch(url, {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json", ...(key ? { "X-API-Key": key } : {}) },
    body: JSON.stringify(body),
    signal,
  }, name);
  return response.json() as Promise<unknown>;
}

const ignavSegment = z.object({
  departure_airport: airport,
  arrival_airport: airport,
  departure_time_local: localTime,
  arrival_time_local: localTime,
  marketing_carrier_code: z.string().nullish(),
  flight_number: z.string().nullish(),
}).transform(s => ({
  from: s.departure_airport, to: s.arrival_airport, depart: s.departure_time_local, arrive: s.arrival_time_local,
  flight: s.marketing_carrier_code && s.flight_number ? `${s.marketing_carrier_code}${s.flight_number}` : "",
}));
const ignavLeg = z.object({
  segments: z.array(ignavSegment), carrier: z.string().nullish(), duration_minutes: z.number().nullish(),
}).transform(l => ({ segments: l.segments, carrier: l.carrier ?? undefined, minutes: l.duration_minutes ?? undefined }));
const ignavFare = z.object({
  ignav_id: z.string().min(1),
  price: z.object({ amount: z.number(), currency: airport }),
  cabin_class: z.string(),
  outbound: ignavLeg,
  inbound: ignavLeg.nullish(),
});

export const ignavProvider: FlightProvider = {
  id: "ignav", name: "Ignav", kind: "cached", supportsAnywhere: false, economyOnly: false,
  configured: () => process.env.IGNAV_ENABLED === "1" && !!process.env.IGNAV_API_KEY?.trim(),
  unsupported: input => exactRoute(input) ? undefined : "requires exact dates and one destination",
  primaryPublicFare: true,
  async search(input, signal) {
    const json = await searchJson(`https://ignav.com/api/fares/${input.oneWay ? "one-way" : "round-trip"}`,
      process.env.IGNAV_API_KEY, {
        origin: input.origin, destination: input.destinations[0], departure_date: input.departDate,
        return_date: input.returnDate, adults: input.adults, market: (input.market ?? "us").toUpperCase(),
        cabin_class: input.cabin, max_stops: input.directOnly ? 0 : undefined,
      }, signal, "Ignav");
    const body = z.object({ itineraries: z.array(z.unknown()), observed_at: z.iso.datetime({ offset: true }).nullish() }).safeParse(json);
    if (!body.success) throw new ProviderError("unavailable", "Ignav returned an invalid fare response");
    const fetchedAt = new Date().toISOString();
    return body.data.itineraries.flatMap(row => {
      const parsed = ignavFare.safeParse(row);
      if (!parsed.success || parsed.data.cabin_class !== input.cabin) return [];
      const { price, outbound, inbound } = parsed.data;
      const deal = normalize({ price: price.amount, currency: price.currency, outbound, inbound, observedAt: body.data.observed_at },
        input, ignavProvider, fetchedAt, parsed.data.ignav_id);
      return deal ? [deal] : [];
    });
  },
};

const letsfgSegment = z.object({
  origin: airport, destination: airport, departure: localTime, arrival: localTime,
  flight_no: z.string(), cabin_class: z.string(),
});
const letsfgLeg = z.object({ segments: z.array(letsfgSegment), total_duration_seconds: z.number().nonnegative().optional() });
const letsfgFare = z.object({
  id: z.string().min(1),
  price: z.number(), currency: airport, owner_airline: z.string().nullish(), outbound: letsfgLeg, inbound: letsfgLeg.nullish(),
  source_tier: z.string().nullish(), self_transfer: z.unknown().optional(), split_ticket: z.unknown().optional(),
  combo_type: z.string().nullish(),
  fetched_at: z.iso.datetime({ local: true, offset: true }).nullish(),
});
const cabinCode: Record<Cabin, string> = { economy: "M", premium_economy: "W", business: "C", first: "F" };
const letsfgSandbox = () => process.env.LETSFG_ENABLED === "sandbox";

export const letsfgProvider: FlightProvider = {
  id: "letsfg", name: "LetsFG", kind: "cached", supportsAnywhere: false, economyOnly: false,
  configured: () => letsfgSandbox() || (process.env.LETSFG_ENABLED === "live" && !!process.env.LETSFG_API_KEY?.trim()),
  unsupported(input) {
    if (!exactRoute(input)) return "requires exact dates and one destination";
    // shortcut: sandbox prices repeat across party sizes; accept groups once the live price basis is verified.
    if (input.adults !== 1) return "only supports one adult until multi-passenger pricing is verified";
    if (input.market && input.market !== "us") return "cannot target the selected point of sale";
  },
  primaryPublicFare: true,
  cacheScope: () => process.env.LETSFG_ENABLED,
  timeoutMs: 90_000,
  async search(input, signal) {
    const sandbox = letsfgSandbox();
    const json = await searchJson(`https://letsfg.co/developers/api/v1/${sandbox ? "sandbox/" : ""}flights/search`,
      sandbox ? undefined : process.env.LETSFG_API_KEY, {
        origin: input.origin, destination: input.destinations[0], date_from: input.departDate,
        return_from: input.returnDate, adults: input.adults, cabin_class: cabinCode[input.cabin],
        currency: input.currency, max_stopovers: input.directOnly ? 0 : undefined, airline_only: true, limit: 20,
      }, signal, "LetsFG");
    const body = z.object({ offers: z.array(z.unknown()), passenger_ids: z.array(z.string()), source_tier: z.string().nullish() }).safeParse(json);
    if (!body.success || body.data.passenger_ids.length !== input.adults)
      throw new ProviderError("unavailable", "LetsFG returned an invalid fare response");
    const fetchedAt = new Date().toISOString();
    return body.data.offers.flatMap(row => {
      const parsed = letsfgFare.safeParse(row);
      if (!parsed.success) return [];
      const { price, currency, outbound, inbound, owner_airline, fetched_at, source_tier, self_transfer, split_ticket, combo_type } = parsed.data;
      if ((self_transfer && self_transfer !== "false") || split_ticket === true || split_ticket === "true" || combo_type === "virtual_interlining") return [];
      const both = [...outbound.segments, ...(inbound?.segments ?? [])];
      if (!both.every(s => s.cabin_class.toLowerCase().replace(/[ -]/g, "_") === input.cabin)) return [];
      const mapLeg = (l: z.infer<typeof letsfgLeg>) => ({
        carrier: owner_airline ?? undefined,
        minutes: l.total_duration_seconds === undefined ? undefined : Math.round(l.total_duration_seconds / 60),
        segments: l.segments.map(s => ({ from: s.origin, to: s.destination, depart: s.departure, arrive: s.arrival, flight: s.flight_no })),
      });
      const observedAt = fetched_at && /(?:Z|[+-]\d\d:\d\d)$/.test(fetched_at) ? fetched_at : undefined;
      const deal = normalize({ price, currency, outbound: mapLeg(outbound), inbound: inbound && mapLeg(inbound), observedAt },
        input, letsfgProvider, fetchedAt, parsed.data.id, sandbox || source_tier === "sandbox" || body.data.source_tier === "sandbox");
      return deal ? [deal] : [];
    });
  },
};
