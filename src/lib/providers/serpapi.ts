import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { airports } from "@/lib/airports/server";
import { MAX_DAYS_AHEAD, datePairs } from "@/lib/search/schema";
import { REGIONS, type Cabin, type Deal, type Market, type SearchInput } from "@/lib/types";
import { ProviderError, providerFetch, type FlightProvider } from "./types";

/**
 * SerpApi's Google Flights engine. It reads Google Flights results (the owner approved this
 * exception to the no-scraping rule on 2026-12-01). Each request uses one search from a
 * 250/month free quota, so a user search makes at most this many requests.
 */
export const SERPAPI_MAX_REQUESTS = 2;
/** The only booking endpoint a handoff form may post to. */
export const GOOGLE_BOOKING_URL = "https://www.google.com/travel/clk/f";
/** Direct-checkout links are deliberately short-lived; the airline still makes the final price authoritative. */
export const BOOKING_HANDOFF_TTL_MS = 2 * 60_000;

const CLASS: Record<Cabin, string> = { economy: "1", premium_economy: "2", business: "3", first: "4" };

interface SerpAirport { id: string; time: string }
interface SerpSegment { departure_airport: SerpAirport; arrival_airport: SerpAirport; airline: string; flight_number: string; travel_class?: string }
interface SerpItinerary { flights: SerpSegment[]; price?: number; total_duration?: number; departure_token?: string; booking_token?: string }
interface SerpOption {
  book_with?: string;
  airline?: boolean;
  price?: number;
  option_title?: string;
  marketed_as?: string[];
  baggage_prices?: string[];
  extensions?: string[];
  booking_request?: { url?: string; post_data?: string };
  booking_phone?: string;
}
interface SerpResponse {
  error?: string;
  best_flights?: SerpItinerary[];
  other_flights?: SerpItinerary[];
  search_parameters?: { adults?: number | string; currency?: string; gl?: string };
  booking_options?: { together?: SerpOption; separate_tickets?: boolean }[];
  selected_flights?: { flights: SerpSegment[] }[];
}

async function serp(params: Record<string, string>, signal: AbortSignal): Promise<SerpResponse> {
  const url = new URL("https://serpapi.com/search.json");
  for (const [k, v] of Object.entries({ engine: "google_flights", hl: "en", gl: "us", ...params, api_key: process.env.SERPAPI_API_KEY! }))
    url.searchParams.set(k, v);
  const res = await providerFetch(url.toString(), { signal }, "SerpApi");
  const body = (await res.json()) as SerpResponse;
  if (body.error) {
    // "No results" is a normal empty answer (sold out, expired token); anything else is a failure.
    if (/hasn't returned any results/i.test(body.error)) return {};
    if (/run out of searches/i.test(body.error)) throw new ProviderError("rate_limited", "SerpApi monthly search quota is used up");
    throw new ProviderError("unavailable", "SerpApi could not run this search");
  }
  return body;
}

const minutes = (t: string) => t.slice(11, 16);

/** A mixed-cabin connection cannot satisfy a request for one cabin on every segment. */
function matchesCabin(flights: SerpSegment[], cabin: Cabin): boolean {
  return flights.length > 0 && flights.every(flight => {
    const label = flight.travel_class?.trim().toLowerCase().replace(/ class$/, "").replace(/ +/g, "_");
    return label === cabin;
  });
}

export function mapSerpItinerary(it: SerpItinerary, ctx: { input: SearchInput; depart: string; ret?: string; fetchedAt: string }): Deal | null {
  const segs = it.flights ?? [];
  if (!matchesCabin(segs, ctx.input.cabin) || typeof it.price !== "number") return null;
  const ref = ctx.ret ? it.departure_token && `d:${it.departure_token}` : it.booking_token && `b:${it.booking_token}`;
  if (!ref) return null;
  const flightNumbers = segs.map((s) => s.flight_number);
  return {
    id: `serpapi:${createHash("sha256").update([ctx.depart, ctx.ret ?? "", ctx.input.adults, ctx.input.cabin, ctx.input.currency, ctx.input.market ?? "us", ...flightNumbers].join("|")).digest("hex").slice(0, 20)}`,
    provider: "serpapi",
    providerName: "Google Flights via SerpApi",
    dataKind: "live",
    origin: segs[0].departure_airport.id,
    destination: segs.at(-1)!.arrival_airport.id,
    departDate: ctx.depart,
    returnDate: ctx.ret,
    priceTotal: it.price,
    // Round trips: the price is Google's cheapest pairing for this outbound; the return isn't chosen yet.
    priceIsEstimate: Boolean(ctx.ret),
    currency: ctx.input.currency,
    market: ctx.input.market ?? "us",
    adults: ctx.input.adults,
    cabin: ctx.input.cabin,
    stops: segs.length - 1,
    durationMinutes: it.total_duration,
    carrier: [...new Set(segs.map((s) => s.airline))].join(" + "),
    flightNumbers,
    segmentKeys: segs.map(segmentKey),
    departTime: minutes(segs[0].departure_airport.time),
    arriveTime: minutes(segs.at(-1)!.arrival_airport.time),
    arriveDayOffset: Math.round((Date.parse(segs.at(-1)!.arrival_airport.time.slice(0, 10)) - Date.parse(segs[0].departure_airport.time.slice(0, 10))) / 86_400_000) || undefined,
    providerRef: ref,
    fetchedAt: ctx.fetchedAt,
    bookingUrl: "",
    bookingLabel: "Check airline booking",
  };
}

export const serpapiProvider: FlightProvider = {
  id: "serpapi",
  name: "Google Flights via SerpApi",
  kind: "live",
  supportsAnywhere: false,
  economyOnly: false,
  configured: () => Boolean(process.env.SERPAPI_API_KEY),

  async search(input, signal) {
    const destinations = input.destinations.filter((d) => d !== "ANY");
    const pairs = datePairs(input, Math.max(1, Math.floor(SERPAPI_MAX_REQUESTS / destinations.length)));
    const jobs = destinations.flatMap((destination) => pairs.map((p) => ({ destination, ...p }))).slice(0, SERPAPI_MAX_REQUESTS);
    const results = await Promise.allSettled(
      jobs.map(async ({ destination, depart, ret }) => {
        const body = await serp(
          {
            departure_id: airports.area(input.origin).join(","),
            arrival_id: airports.area(destination).join(","),
            outbound_date: depart,
            ...(ret ? { return_date: ret, type: "1" } : { type: "2" }),
            adults: String(input.adults),
            currency: input.currency,
            gl: input.market ?? "us",
            travel_class: CLASS[input.cabin],
            stops: input.directOnly ? "1" : "0",
          },
          signal,
        );
        const fetchedAt = new Date().toISOString();
        return [...(body.best_flights ?? []), ...(body.other_flights ?? [])]
          .map((it) => mapSerpItinerary(it, { input, depart, ret, fetchedAt }))
          .filter((d): d is Deal => d !== null);
      }),
    );
    const ok = results.filter((r) => r.status === "fulfilled").flatMap((r) => r.value);
    if (!ok.length) {
      const failed = results.find((r) => r.status === "rejected");
      if (failed) throw failed.reason;
    }
    return ok;
  },
};

export interface BookingSegment { segmentKey?: string; flight: string; airline: string; from: string; to: string; depart: string; arrive: string }
export interface BookingOption {
  seller: string;
  /** SerpApi's flag that the seller is the airline itself. */
  airline: boolean;
  fareBrand?: string;
  price: number;
  baggage: string[];
  terms: string[];
  /** Present only for airline sellers with a well-formed Google booking request. */
  handoffToken?: string;
  phone?: string;
}
export interface BookingCheck {
  checkedAt: string;
  /** After this time the UI must suppress handoff links and require a fresh supplier check. */
  expiresAt: string;
  currency: string;
  market: Market;
  adults: number;
  searchedPrice: number;
  originalSource?: string;
  segments: BookingSegment[];
  options: BookingOption[];
  notes: string[];
}

function segmentKey(segment: SerpSegment): string {
  const { flight_number: flight, departure_airport: from, arrival_airport: to } = segment;
  const timestamp = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
  if (!flight || !from.id || !to.id || !timestamp.test(from.time) || !timestamp.test(to.time)) return "";
  return JSON.stringify([flight, from.id, from.time, to.id, to.time]);
}

const toSegment = (s: SerpSegment): BookingSegment => ({
  segmentKey: segmentKey(s),
  flight: s.flight_number,
  airline: s.airline,
  from: s.departure_airport.id,
  to: s.arrival_airport.id,
  depart: `${s.departure_airport.time.slice(0, 10)} ${minutes(s.departure_airport.time)}`,
  arrive: minutes(s.arrival_airport.time),
});

/** Returns the `u` token if the request is exactly a POST of `u` to Google's booking endpoint. */
export function handoffToken(req?: { url?: string; post_data?: string }): string | undefined {
  if (req?.url !== GOOGLE_BOOKING_URL || !req.post_data) return undefined;
  const p = new URLSearchParams(req.post_data);
  const u = p.get("u");
  if ([...p.keys()].length !== 1 || !u) return undefined;
  // The browser form serializes this one field canonically. Accept only an identical supplier body
  // so decoding and rendering the hidden input cannot alter the required POST bytes.
  return new URLSearchParams({ u }).toString() === req.post_data ? u : undefined;
}

export interface ReturnChoice {
  segments: BookingSegment[];
  /** Round-trip party total with this return. */
  price: number;
  durationMinutes?: number;
  bookingToken: string;
}

const TOKEN_RE = /^[A-Za-z0-9+/=_-]{10,8000}$/;

function serpRef(deal: Deal): { kind: "d" | "b"; token: string } {
  const ref = deal.providerRef ?? "";
  if (deal.provider !== "serpapi" || !/^[db]:/.test(ref) || !TOKEN_RE.test(ref.slice(2))) throw new ProviderError("bad_request", "Offer unavailable");
  return { kind: ref[0] as "d" | "b", token: ref.slice(2) };
}

const checkParams = (deal: Deal) => ({
  departure_id: deal.origin,
  arrival_id: deal.destination,
  outbound_date: deal.departDate,
  ...(deal.returnDate ? { return_date: deal.returnDate, type: "1" } : { type: "2" }),
  adults: String(deal.adults),
  currency: deal.currency,
  gl: deal.market ?? "us",
  travel_class: CLASS[deal.cabin],
  no_cache: "true",
});

const pinnedAirport = z.string().regex(/^[A-Z]{3}$/);
const pinnedTime = z.iso.datetime({ local: true, precision: -1 }).refine(t => !t.endsWith("Z"));
const pinnedSegment = z.tuple([z.string().regex(/^[A-Z0-9]{2}\d{1,4}$/), pinnedAirport, pinnedTime, pinnedAirport, pinnedTime]);
const pinnedLeg = z.array(pinnedSegment).max(6);
const publicItinerary = z.tuple([z.tuple([pinnedLeg, pinnedLeg]), z.number(), z.string(), z.string(), z.string()]);
const canonicalFlight = (value: string) => value.replaceAll(" ", "");

function publicFareLegs(deal: Deal) {
  if (!deal.searchOnly || deal.dataKind !== "cached" || !["ignav", "letsfg"].includes(deal.provider) || !deal.searchItineraryKey) return;
  try {
    const parsed = publicItinerary.safeParse(JSON.parse(deal.searchItineraryKey));
    if (!parsed.success) return;
    const [[outbound, back], adults, cabin, currency, market] = parsed.data;
    if (adults !== deal.adults || cabin !== deal.cabin || currency !== deal.currency || market !== (deal.market ?? "us")) return;
    const legMatches = (leg: typeof outbound, from: string, to: string, date: string) =>
      leg[0]?.[1] === from && leg[0]?.[2].slice(0, 10) === date && leg.at(-1)?.[3] === to &&
      leg.every((seg, i) => i === 0 || (leg[i - 1][3] === seg[1] && leg[i - 1][4] <= seg[2]));
    if (!legMatches(outbound, deal.origin, deal.destination, deal.departDate)) return;
    if (deal.returnDate ? !legMatches(back, deal.returnOrigin ?? deal.destination, deal.returnDestination ?? deal.origin, deal.returnDate) : back.length) return;
    return deal.returnDate ? [outbound, back] : [outbound];
  } catch {
    return undefined;
  }
}

export function canRecheckPublicFare(deal: Deal): boolean {
  return serpapiProvider.configured() && Boolean(publicFareLegs(deal));
}

function pinnedBookingParams(deal: Deal, legs: NonNullable<ReturnType<typeof publicFareLegs>>) {
  const [outbound, back] = legs.map(leg => leg.map(([flight_number, departure_id, depart, arrival_id]) => ({
    flight_number, departure_id, arrival_id, date: depart.slice(0, 10),
  })));
  const { adults, currency, gl, travel_class, no_cache, type } = checkParams(deal);
  return { adults, currency, gl, travel_class, no_cache, type,
    selected_flights_json: JSON.stringify({ outbound, return: back }) };
}

/** Fresh return flights Google Flights sells with this outbound, cheapest first. Round trips only. */
export async function listSerpReturns(deal: Deal, signal: AbortSignal): Promise<ReturnChoice[]> {
  const ref = serpRef(deal);
  if (ref.kind !== "d") throw new ProviderError("bad_request", "Offer unavailable");
  const body = await serp({ ...checkParams(deal), departure_token: ref.token }, signal);
  const choices = [...(body.best_flights ?? []), ...(body.other_flights ?? [])]
    .filter((r) => typeof r.price === "number" && r.booking_token && TOKEN_RE.test(r.booking_token) && matchesCabin(r.flights ?? [], deal.cabin))
    .map((r) => ({ segments: r.flights.map(toSegment), price: r.price!, durationMinutes: r.total_duration, bookingToken: r.booking_token! }))
    .sort((a, b) => a.price - b.price);
  if (!choices.length) throw new ProviderError("unavailable", "No return flights are available for this outbound any more");
  return choices;
}

/**
 * Fresh booking options for the itinerary, checked against the search. Round trips need the return
 * the traveller picked (`ret`, from listSerpReturns, verified by the caller).
 */
export async function checkSerpBooking(deal: Deal, signal: AbortSignal, ret?: { bookingToken: string; price: number; flights: string[]; segmentKeys?: string[] }): Promise<BookingCheck> {
  const pinned = deal.searchOnly ? publicFareLegs(deal) : undefined;
  let params: Record<string, string>;
  if (deal.searchOnly) {
    if (!pinned || ret || !serpapiProvider.configured()) throw new ProviderError("bad_request", "This itinerary cannot be rechecked");
    params = pinnedBookingParams(deal, pinned);
  } else {
    const ref = serpRef(deal);
    if (ref.kind === "d" && (!ret || !TOKEN_RE.test(ret.bookingToken))) throw new ProviderError("bad_request", "Choose a return flight first");
    params = { ...checkParams(deal), booking_token: ref.kind === "d" ? ret!.bookingToken : ref.token };
  }
  const notes: string[] = [];
  const body = await serp(params, signal);
  const legs = (body.selected_flights ?? []).map((leg) => leg.flights.map(toSegment));
  if (!legs.length) throw new ProviderError("unavailable", "This itinerary is no longer offered");
  if (legs.length !== (deal.returnDate ? 2 : 1))
    throw new ProviderError("unavailable", "The flights changed since the search");
  function matchesLeg(segments: BookingSegment[], flights: string[] | undefined, keys: string[] | undefined, from: string, to: string, day: string) {
    return flights?.length === segments.length && segments.length > 0 &&
      keys?.length === segments.length && segments.every((segment, i) => segment.flight === flights[i] && !!segment.segmentKey && segment.segmentKey === keys[i]) &&
      segments[0].from === from && segments.at(-1)?.to === to && segments[0].depart.slice(0, 10) === day;
  }
  if (pinned) {
    const matched = pinned.every((leg, i) => leg.length === legs[i].length && leg.every(([flight, from, depart, to, arrive], j) => {
      const selected = body.selected_flights![i].flights[j];
      return canonicalFlight(selected.flight_number) === flight &&
        selected.departure_airport.id === from && selected.arrival_airport.id === to &&
        selected.departure_airport.time === depart.replace("T", " ") && selected.arrival_airport.time === arrive.replace("T", " ");
    }));
    if (!matched) throw new ProviderError("unavailable", "Google Flights could not match every selected flight and time");
    if (body.search_parameters?.gl && body.search_parameters.gl !== params.gl)
      throw new ProviderError("unavailable", "The booking check returned a different market");
  } else {
    if (!matchesLeg(legs[0], deal.flightNumbers, deal.segmentKeys, deal.origin, deal.destination, deal.departDate))
      throw new ProviderError("unavailable", "The flights changed since the search");
    if (deal.returnDate && !matchesLeg(legs[1], ret?.flights, ret?.segmentKeys, deal.returnOrigin ?? deal.destination,
      deal.returnDestination ?? deal.origin, deal.returnDate))
      throw new ProviderError("unavailable", "The return flights changed since you picked them");
  }
  if (body.selected_flights?.some(leg => !matchesCabin(leg.flights, deal.cabin)))
    throw new ProviderError("unavailable", "The supplier could not confirm your selected cabin on every flight");
  const segments = legs.flat();
  if (String(body.search_parameters?.adults) !== String(deal.adults) || body.search_parameters?.currency !== deal.currency)
    throw new ProviderError("unavailable", "The booking check did not match your party size or currency");

  const flights = segments.map(s => canonicalFlight(s.flight)).join();
  const options: BookingOption[] = [];
  for (const o of body.booking_options ?? []) {
    const t = o.together;
    if (o.separate_tickets || !t || typeof t.price !== "number" || !Number.isFinite(t.price) || t.price <= 0 || !t.book_with) {
      if (o.separate_tickets || !t) notes.push("Some sellers only sell this trip as separate tickets; they are not shown.");
      continue;
    }
    if (t.marketed_as && t.marketed_as.map(canonicalFlight).join() !== flights) {
      notes.push(`${t.book_with} quoted different flights, so it is not shown.`);
      continue;
    }
    const airline = t.airline === true;
    options.push({
      seller: t.book_with,
      airline,
      fareBrand: t.option_title,
      price: t.price,
      baggage: t.baggage_prices ?? [],
      terms: t.extensions ?? [],
      handoffToken: airline ? handoffToken(t.booking_request) : undefined,
      phone: t.booking_phone,
    });
  }
  options.sort((a, b) => Number(b.airline) - Number(a.airline) || a.price - b.price);
  const checkedAt = new Date();
  return {
    checkedAt: checkedAt.toISOString(),
    expiresAt: new Date(checkedAt.getTime() + BOOKING_HANDOFF_TTL_MS).toISOString(),
    currency: deal.currency,
    market: deal.market ?? "us",
    adults: deal.adults,
    searchedPrice: ret?.price ?? deal.priceTotal,
    originalSource: pinned ? deal.providerName : undefined,
    segments,
    options,
    notes: [...new Set(notes)],
  };
}

/** A destination idea from Google's Explore map: a recent price for some dates, not a checked fare. */
export interface ExploreLead {
  destination: string;
  name: string;
  country?: string;
  departDate: string;
  returnDate?: string;
  price: number;
  currency: string;
  stops?: number;
  durationMinutes?: number;
  airline?: string;
  /** When we fetched it from Google (cache time), so the age can be shown. */
  seenAt?: string;
}
interface SerpExploreDestination {
  name?: string;
  country?: string;
  destination_airport?: { code?: string };
  start_date?: string;
  end_date?: string;
  flight_price?: number;
  flight_duration?: number;
  number_of_stops?: number;
  airline?: string;
}

const DAY_MS = 86_400_000;
const nightsBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

/**
 * Keeps leads that a "Check live fares" search can reproduce: a real airport, a price within budget,
 * a start date inside the searched dates, a return (for round trips) within the trip length and the
 * booking horizon. One lead, the cheapest, per airport; never the origin's own airports.
 */
export function mapExploreDestinations(list: SerpExploreDestination[], input: SearchInput, today = new Date()): ExploreLead[] {
  const [from, until] = input.dateMode === "exact" ? [input.departDate!, input.departDate!] : [input.windowStart!, input.windowEnd!];
  const horizon = new Date(today.getTime() + MAX_DAYS_AHEAD * DAY_MS).toISOString().slice(0, 10);
  const best = new Map<string, ExploreLead>();
  for (const d of list) {
    const code = d.destination_airport?.code;
    if (!code || !/^[A-Z]{3}$/.test(code) || typeof d.flight_price !== "number" || !d.start_date || d.start_date < from || d.start_date > until) continue;
    if (airports.area(input.origin).includes(code) || (input.maxPrice && d.flight_price > input.maxPrice)) continue;
    if (!input.oneWay) {
      if (!d.end_date || d.end_date > horizon) continue;
      if (input.dateMode === "exact" ? d.end_date !== input.returnDate : nightsBetween(d.start_date, d.end_date) < (input.tripMin ?? 1) || nightsBetween(d.start_date, d.end_date) > (input.tripMax ?? 30)) continue;
    }
    const lead: ExploreLead = {
      destination: code, name: d.name ?? code, country: d.country, departDate: d.start_date, returnDate: input.oneWay ? undefined : d.end_date,
      price: d.flight_price, currency: input.currency, stops: d.number_of_stops, durationMinutes: d.flight_duration, airline: d.airline,
    };
    const cur = best.get(code);
    if (!cur || lead.price < cur.price) best.set(code, lead);
  }
  return [...best.values()].sort((a, b) => a.price - b.price);
}

const exploreCache = new Map<string, { at: number; body: Promise<{ destinations?: SerpExploreDestination[] }> }>();
const EXPLORE_TTL_MS = 30 * 60_000;
const EXPLORE_CACHE_MAX = 200;

/**
 * One SerpApi Google Travel Explore request for an "anywhere" search. Cached for 30 minutes and
 * shared by concurrent identical searches, so reloading or sharing the page costs nothing.
 */
export function exploreSerp(input: SearchInput, signal: AbortSignal): Promise<ExploreLead[]> {
  const nights = input.tripMax ?? 7;
  const params: Record<string, string> = {
    engine: "google_travel_explore",
    departure_id: airports.area(input.origin).join(","),
    ...(input.region ? { arrival_area_id: REGIONS[input.region].areaId } : {}),
    type: input.oneWay ? "2" : "1",
    ...(input.dateMode === "exact"
      ? { outbound_date: input.departDate!, ...(input.returnDate ? { return_date: input.returnDate } : {}) }
      : { month: String(Number(input.windowStart!.slice(5, 7))), travel_duration: nights <= 3 ? "1" : nights <= 9 ? "2" : "3" }),
    adults: String(input.adults),
    currency: input.currency,
    gl: input.market ?? "us",
    travel_class: CLASS[input.cabin],
    stops: input.directOnly ? "1" : "0",
  };
  // Budget, window and trip length are filtered locally, so they never create a new paid request.
  const key = JSON.stringify(params);
  const now = Date.now();
  let hit = exploreCache.get(key);
  if (!hit || now - hit.at >= EXPLORE_TTL_MS) {
    for (const [k, v] of exploreCache) if (now - v.at >= EXPLORE_TTL_MS) exploreCache.delete(k);
    while (exploreCache.size >= EXPLORE_CACHE_MAX) exploreCache.delete(exploreCache.keys().next().value!);
    hit = { at: now, body: serp(params, signal) as Promise<{ destinations?: SerpExploreDestination[] }> };
    exploreCache.set(key, hit);
    hit.body.catch(() => exploreCache.delete(key));
  }
  const seenAt = new Date(hit.at).toISOString();
  return hit.body.then((body) => mapExploreDestinations(body.destinations ?? [], input).map((l) => ({ ...l, seenAt })));
}
