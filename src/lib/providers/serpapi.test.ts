import { afterEach, describe, expect, it, vi } from "vitest";
import type { Deal, SearchInput } from "@/lib/types";
import { resetUsageLedger } from "@/lib/usage/ledger";
import { mapExploreDestinations, BOOKING_HANDOFF_TTL_MS, GOOGLE_BOOKING_URL, checkSerpBooking, handoffToken, listSerpReturns, mapSerpItinerary, parsePriceInsights, serpapiProvider } from "./serpapi";

// Shapes recorded from a real NYC→AUA response on 2026-12-01 (tokens shortened).
const seg = (flight: string, from: string, to: string, dep: string, arr: string) => ({
  flight_number: flight, travel_class: "Economy", airline: "JetBlue", departure_airport: { id: from, time: dep }, arrival_airport: { id: to, time: arr },
});
const out = seg("B6 1057", "JFK", "AUA", "2027-03-05 09:30", "2027-03-05 15:18");
const back = seg("B6 1058", "AUA", "JFK", "2027-03-08 16:45", "2027-03-08 20:32");
const input: SearchInput = {
  origin: "NYC", destinations: ["AUA"], dateMode: "exact", departDate: "2027-03-05", returnDate: "2027-03-08",
  oneWay: false, adults: 2, cabin: "economy", currency: "USD", market: "br", directOnly: false,
};

const deal = (over: Partial<Deal> = {}): Deal => ({
  ...mapSerpItinerary({ flights: [out], price: 1011, total_duration: 348, departure_token: "dep_token_abc123" }, { input, depart: "2027-03-05", ret: "2027-03-08", fetchedAt: "2026-12-01T00:00:00Z" })!,
  ...over,
});

const option = (over: Record<string, unknown> = {}) => ({
  together: {
    book_with: "JetBlue", airline: true, price: 1011, option_title: "Main Base", marketed_as: ["B6 1057", "B6 1058"],
    baggage_prices: ["1 free carry-on", "1st checked bag: 100"], extensions: ["No refunds"],
    booking_request: { url: GOOGLE_BOOKING_URL, post_data: "u=opaque%2Btoken" }, ...over,
  },
});
// SerpApi echoes adults as a number.
const booking = (options: unknown[], params: { adults: number; currency: string } = { adults: 2, currency: "USD" }) => ({
  search_parameters: params, selected_flights: [{ flights: [out] }, { flights: [back] }], booking_options: options,
});
const pick = { bookingToken: "book_tok_1011", price: 1011, flights: ["B6 1058"], segmentKeys: [JSON.stringify(["B6 1058", "AUA", back.departure_airport.time, "JFK", back.arrival_airport.time])] };
const returns = { best_flights: [{ flights: [back], price: 1200, booking_token: "pricier_tok_1200" }, { flights: [back], price: 1011, booking_token: "book_tok_1011" }] };

function stubSerp(...bodies: unknown[]) {
  const calls: URL[] = [];
  vi.stubGlobal("fetch", vi.fn(async (u: string) => {
    calls.push(new URL(u));
    return new Response(JSON.stringify(bodies.shift()), { status: 200 });
  }));
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  // The in-memory usage ledger is process-wide: without a reset, earlier tests spend the daily
  // SerpApi budget and a later discovery search is refused (order-dependent failure under shuffle).
  resetUsageLedger();
});

describe("SerpApi Google Flights", () => {
  it("maps actual airports, flight numbers and a return-pending round-trip price", () => {
    const d = deal();
    expect(d).toMatchObject({ origin: "JFK", destination: "AUA", flightNumbers: ["B6 1057"], carrier: "JetBlue", priceTotal: 1011, priceIsEstimate: true, dataKind: "live", priceCoverage: "fare_only", connectionProtection: "unknown", market: "br", providerRef: "d:dep_token_abc123", stops: 0, departTime: "09:30", arriveTime: "15:18", arriveDayOffset: undefined });
    const overnight = mapSerpItinerary({ flights: [{ ...out, arrival_airport: { id: "AUA", time: "2027-03-06 00:40" } }], price: 900, departure_token: "dep_token_abc123" }, { input, depart: "2027-03-05", ret: "2027-03-08", fetchedAt: "x" });
    expect(overnight?.arriveDayOffset).toBe(1);
    const usMarket = mapSerpItinerary({ flights: [out], price: 1011, departure_token: "dep_token_abc123" },
      { input: { ...input, market: "us" }, depart: "2027-03-05", ret: "2027-03-08", fetchedAt: "x" });
    expect(usMarket?.id).not.toBe(d.id);
    expect(mapSerpItinerary({ flights: [out] }, { input, depart: "2027-03-05", fetchedAt: "x" })).toBeNull();
  });

  it("only accepts a canonical POST of `u` to Google's booking endpoint as a handoff", () => {
    expect(handoffToken({ url: GOOGLE_BOOKING_URL, post_data: "u=abc" })).toBe("abc");
    expect(handoffToken({ url: GOOGLE_BOOKING_URL, post_data: "u=opaque%2Btoken" })).toBe("opaque+token");
    expect(handoffToken({ url: "https://evil.example/clk", post_data: "u=abc" })).toBeUndefined();
    expect(handoffToken({ url: GOOGLE_BOOKING_URL, post_data: "u=abc&x=1" })).toBeUndefined();
    expect(handoffToken({ url: GOOGLE_BOOKING_URL, post_data: "u=abc&u=def" })).toBeUndefined();
    // The browser would serialize these differently, violating the supplier's send-as-is contract.
    expect(handoffToken({ url: GOOGLE_BOOKING_URL, post_data: "u=space%20token" })).toBeUndefined();
    expect(handoffToken({ url: GOOGLE_BOOKING_URL, post_data: "u=%61bc" })).toBeUndefined();
    expect(handoffToken({ url: GOOGLE_BOOKING_URL })).toBeUndefined();
  });

  it("uses the selected market independently from currency in the initial search", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key");
    const calls = stubSerp({ best_flights: [{ flights: [out], price: 500, booking_token: "booking_tok_500" }] });
    const oneWay = { ...input, oneWay: true, returnDate: undefined, currency: "JPY" as const };
    const deals = await serpapiProvider.search(oneWay, AbortSignal.timeout(1000));
    expect(calls[0].searchParams.get("gl")).toBe("br");
    expect(calls[0].searchParams.get("currency")).toBe("JPY");
    expect(deals[0]).toMatchObject({ market: "br", currency: "JPY", priceTotal: 500 });
  });

  it("lists return flights for the outbound, cheapest first", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key");
    const calls = stubSerp(returns);
    const list = await listSerpReturns(deal(), AbortSignal.timeout(1000));
    expect(calls[0].searchParams.get("departure_token")).toBe("dep_token_abc123");
    expect(calls[0].searchParams.get("gl")).toBe("br");
    expect(calls[0].searchParams.get("currency")).toBe("USD");
    expect(list.map((r) => [r.price, r.bookingToken, r.segments[0].flight, r.segments[0].depart])).toEqual([
      [1011, "book_tok_1011", "B6 1058", "2027-03-08 16:45"],
      [1200, "pricier_tok_1200", "B6 1058", "2027-03-08 16:45"],
    ]);
  });

  it("books the picked return, lists airline-sold fares first and keeps agencies without a link", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key");
    const calls = stubSerp(booking([
      option({ book_with: "Gotogate", airline: undefined, price: 980 }),
      option({ option_title: "Main", price: 1171 }),
      option(),
      option({ book_with: "Other Air", marketed_as: ["XX 1"] }),
    ]));
    const c = await checkSerpBooking(deal(), AbortSignal.timeout(1000), pick);
    expect(calls).toHaveLength(1);
    expect(calls[0].searchParams.get("booking_token")).toBe("book_tok_1011");
    expect(calls[0].searchParams.get("adults")).toBe("2");
    expect(calls[0].searchParams.get("gl")).toBe("br");
    expect(c.searchedPrice).toBe(1011);
    expect(c.market).toBe("br");
    expect(Date.parse(c.expiresAt) - Date.parse(c.checkedAt)).toBe(BOOKING_HANDOFF_TTL_MS);
    expect(c.segments.map((s) => s.flight)).toEqual(["B6 1057", "B6 1058"]);
    expect(c.options.map((o) => [o.seller, o.fareBrand, o.price, Boolean(o.handoffToken)])).toEqual([
      ["JetBlue", "Main Base", 1011, true],
      ["JetBlue", "Main", 1171, true],
      ["Gotogate", "Main Base", 980, false],
    ]);
    expect(c.notes.some((n) => n.includes("Other Air"))).toBe(true);
  });

  it("refuses a check whose party size, currency, outbound or picked return no longer match", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key");
    stubSerp(booking([option()], { adults: 1, currency: "USD" }));
    await expect(checkSerpBooking(deal(), AbortSignal.timeout(1000), pick)).rejects.toThrow(/party size or currency/);
    stubSerp(booking([option()]));
    await expect(checkSerpBooking(deal({ flightNumbers: ["B6 1457"] }), AbortSignal.timeout(1000), pick)).rejects.toThrow(/flights changed/);
    stubSerp(booking([option()]));
    await expect(checkSerpBooking(deal(), AbortSignal.timeout(1000), { ...pick, flights: ["B6 158"] })).rejects.toThrow(/return flights changed/);
  });

  it("rejects the same flight numbers on changed dates, airports or legs", async () => {
    for (const legs of [
      [{ flights: [{ ...out, departure_airport: { ...out.departure_airport, time: "2027-03-06 09:30" } }] }, { flights: [back] }],
      [{ flights: [out] }, { flights: [{ ...back, arrival_airport: { ...back.arrival_airport, id: "EWR" } }] }],
      [{ flights: [out, back] }],
    ]) {
      stubSerp({ ...booking([option()]), selected_flights: legs });
      await expect(checkSerpBooking(deal(), AbortSignal.timeout(1000), pick)).rejects.toThrow(/flights changed/);
    }
  });

  it("rejects a substituted connection airport and a retimed picked return", async () => {
    const first = seg("B6 1", "JFK", "CLT", "2027-03-05 07:00", "2027-03-05 09:00");
    const second = seg("B6 2", "CLT", "AUA", "2027-03-05 10:00", "2027-03-05 15:18");
    const chosen = mapSerpItinerary({ flights: [first, second], price: 1011, departure_token: "dep_token_abc123" },
      { input, depart: input.departDate!, ret: input.returnDate, fetchedAt: "x" })!;
    stubSerp({ ...booking([option()]), selected_flights: [{ flights: [
      { ...first, arrival_airport: { ...first.arrival_airport, id: "MIA" } },
      { ...second, departure_airport: { ...second.departure_airport, id: "MIA" } },
    ] }, { flights: [back] }] });
    await expect(checkSerpBooking(chosen, AbortSignal.timeout(1000), pick)).rejects.toThrow(/flights changed/);
    stubSerp({ ...booking([option()]), selected_flights: [{ flights: [out] }, { flights: [
      { ...back, departure_airport: { ...back.departure_airport, time: "2027-03-08 17:45" } },
    ] }] });
    await expect(checkSerpBooking(deal(), AbortSignal.timeout(1000), pick)).rejects.toThrow(/return flights changed/);
  });

  it("rejects changed departure times, arrival dates and legacy selections", async () => {
    for (const changed of [
      { ...out, departure_airport: { ...out.departure_airport, time: "2027-03-05 11:30" } },
      { ...out, arrival_airport: { ...out.arrival_airport, time: "2027-03-06 15:18" } },
    ]) {
      stubSerp({ ...booking([option()]), selected_flights: [{ flights: [changed] }, { flights: [back] }] });
      await expect(checkSerpBooking(deal(), AbortSignal.timeout(1000), pick)).rejects.toThrow(/flights changed/);
    }
    stubSerp(booking([option()]));
    await expect(checkSerpBooking(deal({ segmentKeys: undefined }), AbortSignal.timeout(1000), pick)).rejects.toThrow(/flights changed/);
  });

  it("requires matching cabin evidence on every leg before offering checkout", async () => {
    const business = { ...out, travel_class: "Business" };
    expect(mapSerpItinerary({ flights: [business], price: 900, booking_token: "book_tok_1011" },
      { input, depart: input.departDate!, fetchedAt: "x" })).toBeNull();
    for (const cabin of ["Premium Economy", "", "First"]) {
      stubSerp({ ...booking([option()]), selected_flights: [{ flights: [out] }, { flights: [{ ...back, travel_class: cabin }] }] });
      await expect(checkSerpBooking(deal(), AbortSignal.timeout(1000), pick)).rejects.toThrow(/selected cabin/);
    }
  });

  it("requires a picked return for round trips and spends no search without one", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key");
    const calls = stubSerp();
    await expect(checkSerpBooking(deal(), AbortSignal.timeout(1000))).rejects.toThrow(/Choose a return flight/);
    expect(calls).toHaveLength(0);
  });

  it("reports sold-out or expired itineraries instead of an empty success", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key");
    stubSerp({ error: "Google hasn't returned any results for this query." });
    await expect(listSerpReturns(deal(), AbortSignal.timeout(1000))).rejects.toThrow(/No return flights/);
    stubSerp({ error: "Google hasn't returned any results for this query." });
    await expect(checkSerpBooking(deal(), AbortSignal.timeout(1000), pick)).rejects.toThrow(/no longer offered/);
    await expect(listSerpReturns(deal({ providerRef: "x:bad" }), AbortSignal.timeout(1000))).rejects.toThrow(/Offer unavailable/);
  });
});

describe("mapExploreDestinations", () => {
  const input = { origin: "NYC", destinations: ["ANY"], dateMode: "flexible", windowStart: "2027-03-01", windowEnd: "2027-03-31", tripMin: 2, tripMax: 3, adults: 2, cabin: "economy", currency: "USD" } as SearchInput;
  it("keeps real airports inside the window, cheapest per airport, never the origin metro", () => {
    const leads = mapExploreDestinations([
      { name: "Los Angeles", country: "United States", destination_airport: { code: "LAX" }, start_date: "2027-03-06", end_date: "2027-03-08", flight_price: 569, number_of_stops: 1 },
      { name: "Los Angeles", destination_airport: { code: "LAX" }, start_date: "2027-03-13", end_date: "2027-03-15", flight_price: 540 },
      { name: "Aruba", destination_airport: { code: "AUA" }, start_date: "2027-04-02", end_date: "2027-04-05", flight_price: 300 },
      { name: "Newark", destination_airport: { code: "EWR" }, start_date: "2027-03-06", flight_price: 10 },
      { name: "No price", destination_airport: { code: "MIA" }, start_date: "2027-03-06" },
      { name: "Too long", destination_airport: { code: "SFO" }, start_date: "2027-03-06", end_date: "2027-03-16", flight_price: 200 },
      { name: "No return", destination_airport: { code: "BOS" }, start_date: "2027-03-06", flight_price: 150 },
      { name: "Over budget", destination_airport: { code: "LHR" }, start_date: "2027-03-06", end_date: "2027-03-08", flight_price: 2000 },
    ], { ...input, maxPrice: 1000 }, new Date("2026-12-01"));
    expect(leads.map((l) => [l.destination, l.price, l.departDate, l.returnDate])).toEqual([["LAX", 540, "2027-03-13", "2027-03-15"]]);
  });
});

// Shape per SerpApi's Google Flights API docs (https://serpapi.com/google-flights-api, "Price insights").
const insightsRaw = { lowest_price: 500, price_level: "low", typical_price_range: [620, 900], price_history: [[1733011200, 640], [1733097600, 610]] };

describe("SerpApi price insights", () => {
  it("parses Google's price level and typical range, and drops price history", () => {
    expect(parsePriceInsights(insightsRaw, "USD")).toEqual({ source: "google_flights", priceLevel: "low", lowestPrice: 500, typicalRange: [620, 900], currency: "USD" });
    expect(parsePriceInsights({ price_level: "High" }, "EUR")).toEqual({ source: "google_flights", priceLevel: "high", currency: "EUR" });
  });

  it("ignores missing or malformed insights instead of failing the search", () => {
    expect(parsePriceInsights(undefined, "USD")).toBeUndefined();
    expect(parsePriceInsights(null, "USD")).toBeUndefined();
    expect(parsePriceInsights("low", "USD")).toBeUndefined();
    expect(parsePriceInsights({ price_history: [[1, 2]] }, "USD")).toBeUndefined();
    expect(parsePriceInsights({ price_level: "cheap", typical_price_range: [900, 620] }, "USD")).toBeUndefined();
    expect(parsePriceInsights({ price_level: "typical", typical_price_range: ["620", 900], lowest_price: -1 }, "USD"))
      .toEqual({ source: "google_flights", priceLevel: "typical", currency: "USD" });
    expect(parsePriceInsights({ typical_price_range: [620, 900, 1000] }, "USD")).toBeUndefined();
  });

  it("attaches insights from the same search response with no extra request", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key");
    const oneWay = { ...input, oneWay: true, returnDate: undefined };
    const body = { search_parameters: { currency: "USD" }, best_flights: [{ flights: [out], price: 500, booking_token: "booking_tok_500" }] };
    const plain = stubSerp(body);
    await serpapiProvider.search(oneWay, AbortSignal.timeout(1000));
    resetUsageLedger();
    const calls = stubSerp({ ...body, price_insights: insightsRaw });
    const deals = await serpapiProvider.search(oneWay, AbortSignal.timeout(1000));
    expect(calls).toHaveLength(plain.length);
    expect(calls).toHaveLength(1);
    expect(deals[0].priceInsights).toEqual({ source: "google_flights", priceLevel: "low", lowestPrice: 500, typicalRange: [620, 900], currency: "USD" });
  });

  it("labels insights with the currency SerpApi actually answered in", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key");
    const oneWay = { ...input, oneWay: true, returnDate: undefined };
    stubSerp({ search_parameters: { currency: "EUR" }, price_insights: insightsRaw, best_flights: [{ flights: [out], price: 500, booking_token: "booking_tok_500" }] });
    const deals = await serpapiProvider.search(oneWay, AbortSignal.timeout(1000));
    expect(deals[0].priceInsights?.currency).toBe("EUR");
  });
});
