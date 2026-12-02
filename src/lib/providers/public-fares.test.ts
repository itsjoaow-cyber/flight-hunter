import { afterEach, describe, expect, it, vi } from "vitest";
import type { Deal, SearchInput } from "@/lib/types";
import { runSearch } from "./index";
import { ignavProvider, letsfgProvider } from "./public-fares";
import { providerHealth, searchProvider } from "./search-provider";
import { ProviderError, type FlightProvider } from "./types";

const input: SearchInput = {
  origin: "JFK", destinations: ["LAX"], dateMode: "exact", departDate: "2027-03-05", returnDate: "2027-03-08",
  oneWay: false, adults: 2, cabin: "economy", currency: "USD", directOnly: true,
};
const outbound = {
  from: "JFK", to: "LAX", depart: "2027-03-05T15:45:00", arrive: "2027-03-05T19:00:00", flight: "100",
};
const inbound = {
  from: "LAX", to: "JFK", depart: "2027-03-08T15:15:00", arrive: "2027-03-08T23:45:00", flight: "101",
};
const observed = new Date().toISOString();
const ignavLeg = (s: typeof outbound) => ({
  carrier: "American Airlines", duration_minutes: 360, segments: [{
    departure_airport: s.from, arrival_airport: s.to, departure_time_local: s.depart, arrival_time_local: s.arrive,
    marketing_carrier_code: "AA", flight_number: s.flight,
  }],
});
const ignavRow = {
  ignav_id: "private-lookup-token", price: { amount: 342, currency: "USD", status: "verified" },
  outbound: ignavLeg(outbound), inbound: ignavLeg(inbound), cabin_class: "economy",
};
const letsLeg = (s: typeof outbound) => ({
  total_duration_seconds: 21600, segments: [{
    origin: s.from, destination: s.to, departure: s.depart, arrival: s.arrive, flight_no: `AA${s.flight}`, cabin_class: "economy",
  }],
});
const letsRow = {
  id: "offer-a", price: 342, currency: "USD", owner_airline: "AA",
  outbound: letsLeg(outbound), inbound: letsLeg(inbound), fetched_at: "2026-12-02T23:42:03.815825",
};
const mockReply = (body: unknown) => vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json(body));
const signal = new AbortController().signal;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("public fare adapters", () => {
  it("requires opt-in and a server key for live modes", () => {
    vi.stubEnv("IGNAV_API_KEY", "");
    vi.stubEnv("IGNAV_ENABLED", "1");
    expect(ignavProvider.configured()).toBe(false);
    vi.stubEnv("IGNAV_API_KEY", "test-key");
    expect(ignavProvider.configured()).toBe(true);
    vi.stubEnv("LETSFG_API_KEY", "");
    vi.stubEnv("LETSFG_ENABLED", "live");
    expect(letsfgProvider.configured()).toBe(false);
    vi.stubEnv("LETSFG_ENABLED", "sandbox");
    expect(letsfgProvider.configured()).toBe(true);
  });

  it("validates the Ignav trip and preserves the original retrieval time and search-only status", async () => {
    vi.stubEnv("IGNAV_API_KEY", "test-key");
    const fetch = mockReply({ observed_at: observed, itineraries: [
      ignavRow, { ...ignavRow, inbound: undefined },
      { ...ignavRow, price: { amount: -1, currency: "USD" } },
      { ...ignavRow, price: { amount: 100, currency: "CAD" } },
    ] });
    vi.stubGlobal("fetch", fetch);
    const deals = await ignavProvider.search(input, signal);
    expect(deals).toHaveLength(1);
    expect(deals[0]).toMatchObject({
      priceTotal: 342, currency: "USD", adults: 2, origin: "JFK", destination: "LAX", returnOrigin: "LAX",
      returnDestination: "JFK", dataKind: "cached", searchOnly: true, observedAt: observed, bookingUrl: "",
    });
    expect(deals[0].searchItineraryKey).toContain("AA101");
    expect(JSON.stringify(deals)).not.toContain("private-lookup-token");
    expect(fetch.mock.calls[0][0]).toBe("https://ignav.com/api/fares/round-trip");
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string)).toMatchObject({
      adults: 2, market: "US", max_stops: 0, return_date: input.returnDate,
    });
  });

  it("accepts an Ignav one-way fare with unknown observation time", async () => {
    const fetch = mockReply({ observed_at: null, itineraries: [{ ...ignavRow, inbound: null }] });
    vi.stubGlobal("fetch", fetch);
    const [deal] = await ignavProvider.search({ ...input, oneWay: true, returnDate: undefined }, signal);
    expect(deal?.observedAt).toBeUndefined();
    expect(deal?.returnDate).toBeUndefined();
    expect(fetch.mock.calls[0][0]).toContain("one-way");
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string)).not.toHaveProperty("return_date");
  });

  it("labels the actual keyless LetsFG sandbox schema and rejects self-transfers or mixed cabins", async () => {
    vi.stubEnv("LETSFG_ENABLED", "sandbox");
    const fetch = mockReply({ passenger_ids: ["p_0"], offers: [
      letsRow, { ...letsRow, self_transfer: "unprotected" },
      { ...letsRow, outbound: { segments: [{ ...letsRow.outbound.segments[0], cabin_class: "business" }] } },
    ] });
    vi.stubGlobal("fetch", fetch);
    expect(letsfgProvider.unsupported?.(input)).toMatch(/one adult/);
    const deals = await letsfgProvider.search({ ...input, adults: 1 }, signal);
    expect(deals).toHaveLength(1);
    expect(deals[0]).toMatchObject({ dataKind: "test", provider: "letsfg", priceTotal: 342, bookingUrl: "", searchOnly: true });
    expect(deals[0].observedAt).toBeUndefined();
    expect(fetch.mock.calls[0][0]).toContain("/sandbox/");
    expect(fetch.mock.calls[0][1]?.headers).not.toHaveProperty("X-API-Key");
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string)).toMatchObject({ airline_only: true, cabin_class: "M", max_stopovers: 0 });
  });

  it("accepts explicit no-results responses and rejects malformed envelopes", async () => {
    const fetch = mockReply({ itineraries: [] });
    vi.stubGlobal("fetch", fetch);
    await expect(ignavProvider.search(input, signal)).resolves.toEqual([]);
    fetch.mockImplementation(async () => Response.json({ error: "malformed" }));
    await expect(ignavProvider.search(input, signal)).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("refuses to send requests when the new provider's budget is zero", async () => {
    vi.stubEnv("IGNAV_DAILY_BUDGET", "0");
    const fetch = mockReply({ itineraries: [] });
    vi.stubGlobal("fetch", fetch);
    await expect(ignavProvider.search(input, signal)).rejects.toMatchObject({ kind: "rate_limited" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

const provider = (id: string, search: FlightProvider["search"], primaryPublicFare = false): FlightProvider => ({
  id, name: id, kind: "cached", configured: () => true, supportsAnywhere: false, economyOnly: false, search, primaryPublicFare,
});
const observation = (id: string, overrides: Partial<Deal> = {}): Deal => ({
  id, provider: id, providerName: id, dataKind: "cached", searchOnly: true, searchItineraryKey: "full-itinerary",
  origin: "JFK", destination: "LAX", departDate: input.departDate!, returnDate: input.returnDate,
  priceTotal: 342, priceIsEstimate: false, currency: "USD", adults: 2, cabin: "economy", stops: 0,
  bookingUrl: "", bookingLabel: "", fetchedAt: observed, observedAt: observed, ...overrides,
});

describe("public fare orchestration", () => {
  it("merges the same itinerary and observed total, preserving provenance and another itinerary", async () => {
    const a = provider("merge-a", async () => [observation("merge-a")]);
    const b = provider("merge-b", async () => [
      observation("merge-b", { observedAt: "2026-01-01T00:00:00Z" }),
      observation("merge-other", { provider: "merge-b", searchItineraryKey: "different-return" }),
    ]);
    const result = await runSearch(input, [a, b]);
    expect(result.deals).toHaveLength(2);
    expect(result.deals[0].matchingSources).toMatchObject([{ provider: "merge-b", observedAt: "2026-01-01T00:00:00Z" }]);
    expect(result.coverage[1].results.cached).toBe(2);
  });

  it("keeps distinct same-provider fares when their complete itinerary and price match", async () => {
    const a = provider("brands-a", async () => [observation("brands-a"), observation("second-brand", { provider: "brands-a" })]);
    const b = provider("brands-b", async () => [observation("brands-b")]);
    expect((await runSearch(input, [a, b])).deals).toHaveLength(3);
  });

  it("spends SerpApi only for uncovered searches, and retains provider cache partitions", async () => {
    vi.stubEnv("SERPAPI_SEARCH_MODE", "fallback");
    const search = vi.fn(async () => []);
    const fallback = provider("serpapi", search);
    const primary = provider("primary", async q => q.adults === 2 ? [observation("primary")] : [], true);
    expect((await runSearch(input, [fallback, primary])).coverage[0].status).toBe("skipped");
    expect(search).not.toHaveBeenCalled();
    await runSearch({ ...input, adults: 3 }, [fallback, primary]);
    await runSearch({ ...input, adults: 3, maxPrice: 800 }, [fallback, primary]);
    expect(search).toHaveBeenCalledTimes(1);
    await runSearch({ ...input, compareMarket: "gb" }, [fallback, primary]);
    expect(search).toHaveBeenCalledTimes(2);
  });

  it("uses fallback when the only matching primary result is sandbox or outside the selected airports", async () => {
    const primary = provider("synthetic", async () => [
      observation("synthetic", { dataKind: "test" }),
      observation("nearby", { provider: "synthetic", destination: "ONT" }),
    ], true);
    const search = vi.fn(async () => []);
    await runSearch({ ...input, departDate: "2027-03-06" }, [provider("serpapi", search), primary]);
    expect(search).toHaveBeenCalledOnce();
  });

  it("retries an unavailable primary without losing the cached fallback", async () => {
    const q = { ...input, departDate: "2027-03-09" };
    const primarySearch = vi.fn<FlightProvider["search"]>()
      .mockRejectedValueOnce(new ProviderError("unavailable", "down"))
      .mockResolvedValueOnce([observation("recovery", { departDate: q.departDate })]);
    const fallbackSearch = vi.fn(async () => [observation("serpapi", { departDate: q.departDate })]);
    const sources = [provider("recovery", primarySearch, true), provider("serpapi", fallbackSearch)];
    const first = await runSearch(q, sources);
    expect(first.coverage.map(p => p.status)).toEqual(["failed", "searched"]);
    const second = await runSearch(q, sources);
    expect(second.coverage.map(p => p.status)).toEqual(["searched", "skipped"]);
    expect(second.deals.map(d => d.provider)).toEqual(["recovery"]);
    expect(fallbackSearch).toHaveBeenCalledOnce();
  });

  it("opens after consecutive failures and allows one recovery probe", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const send = vi.fn<FlightProvider["search"]>().mockRejectedValue(new ProviderError("unavailable", "down"));
    const p = provider("breaker", send);
    for (let i = 0; i < 3; i++) await expect(searchProvider(p, input)).rejects.toMatchObject({ kind: "unavailable" });
    await expect(searchProvider(p, input)).rejects.toMatchObject({ kind: "circuit_open" });
    expect(providerHealth(p.id).state).toBe("open");
    expect(send).toHaveBeenCalledTimes(3);

    vi.setSystemTime(Date.now() + 121_000);
    let done!: (deals: Deal[]) => void;
    send.mockImplementationOnce(() => new Promise(resolve => { done = resolve; }));
    const probe = searchProvider(p, input);
    await expect(searchProvider(p, { ...input, adults: 3 })).rejects.toMatchObject({ kind: "circuit_open" });
    done([]);
    await expect(probe).resolves.toEqual([]);
    expect(providerHealth(p.id).state).toBe("closed");
  });
});
