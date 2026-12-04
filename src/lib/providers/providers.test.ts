import { afterEach, describe, expect, it, vi } from "vitest";
import { annotateNotable } from "@/lib/deals/notable";
import { formatMoney, isoDurationToMinutes, perTravellerAverage } from "@/lib/format";
import type { Deal, SearchInput } from "@/lib/types";
import { mapDuffelOffer, refreshDuffelTotal } from "./duffel";
import { activeProviders, runSearch } from "./index";
import { fitsWindow, mapTpRow, travelpayoutsProvider } from "./travelpayouts";
import { ProviderError, providerFetch, type FlightProvider } from "./types";

const input: SearchInput = {
  origin: "LIS", destinations: ["BCN"], dateMode: "exact", departDate: "2027-01-10", returnDate: "2027-01-14", oneWay: false,
  adults: 2, cabin: "economy", currency: "EUR", directOnly: false,
};

const mk = (id: string, price: number, extra: Partial<Deal> = {}): Deal => ({
  id, provider: "t", providerName: "T", dataKind: "live", priceEvidence: "current_quote", priceCoverage: "fare_only", origin: "LIS", destination: "BCN", departDate: "2027-01-10", returnDate: "2027-01-14",
  priceTotal: price, priceIsEstimate: false, currency: "EUR", adults: 1, cabin: "economy", stops: 0, fetchedAt: new Date().toISOString(),
  bookingUrl: "https://example.com", bookingLabel: "x", ...extra,
});

const fake = (over: Partial<FlightProvider>): FlightProvider => ({
  id: "fake", name: "Fake", kind: "live", supportsAnywhere: false, economyOnly: false, configured: () => true, search: async () => [], ...over,
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("notable fares", () => {
  it("makes no claim without a baseline of at least 5 comparable fares", () => {
    const out = annotateNotable([mk("a", 20), mk("b", 100), mk("c", 100), mk("d", 100)]);
    expect(out.every((d) => !d.notable)).toBe(true);
  });

  it("flags clear outliers against the median, with its basis", () => {
    const out = annotateNotable([mk("a", 50), mk("b", 100), mk("c", 100), mk("d", 110), mk("e", 120)]);
    const a = out.find((d) => d.id === "a")!;
    expect(a.notable).toMatchObject({ percentBelow: 50, baselineMedian: 100, sampleSize: 5 });
    expect(out.filter((d) => d.notable)).toHaveLength(1);
  });

  it("never makes a notable claim from an unverified price lead", () => {
    const out = annotateNotable([
      mk("lead", 10, { priceEvidence: "unverified" }),
      mk("a", 100), mk("b", 100), mk("c", 100), mk("d", 100), mk("e", 100),
    ]);
    expect(out.find((d) => d.id === "lead")?.notable).toBeUndefined();
  });

  it("never compares across currencies or data kinds", () => {
    const mixed = [mk("a", 50), mk("b", 100, { currency: "USD" }), mk("c", 100, { dataKind: "cached" }), mk("d", 100), mk("e", 100)];
    expect(annotateNotable(mixed).some((d) => d.notable)).toBe(false);
  });

  it("never mixes price coverage in a notable-fare baseline", () => {
    const out = annotateNotable([
      mk("fare-a", 100), mk("fare-b", 100), mk("fare-c", 100), mk("fare-d", 100), mk("fare-e", 100),
      mk("all-in-lead", 10, { priceCoverage: "all_in" }),
      mk("unknown-lead", 5, { priceCoverage: "unknown" }),
    ]);
    expect(out.every((d) => !d.notable)).toBe(true);
  });

  it("never mixes connection-risk scopes in a notable-fare baseline", () => {
    const protectedFare = (id: string, price: number) =>
      mk(id, price, { stops: 1, connectionProtection: "protected" });
    const out = annotateNotable([
      protectedFare("a", 100), protectedFare("b", 100), protectedFare("c", 100),
      protectedFare("d", 100), protectedFare("e", 100),
      mk("unknown-lead", 10, { stops: 1, connectionProtection: "unknown" }),
      mk("self-transfer-lead", 5, { stops: 1, connectionProtection: "self_transfer" }),
    ]);
    expect(out.every((d) => !d.notable)).toBe(true);
  });

  it("never mixes current quotes and observed prices in a notable-fare baseline", () => {
    const out = annotateNotable([
      mk("a", 100), mk("b", 100), mk("c", 100), mk("d", 100), mk("e", 100),
      mk("observed-lead", 10, { priceEvidence: "observed_price" }),
    ]);
    expect(out.every((d) => !d.notable)).toBe(true);
  });

  it("never mixes date, party size, or point-of-sale market in a notable-fare baseline", () => {
    const out = annotateNotable([
      mk("a", 100), mk("b", 100), mk("c", 100), mk("d", 100), mk("e", 100),
      mk("date-lead", 15, { departDate: "2027-03-06" }),
      mk("party-lead", 10, { adults: 2 }),
      mk("market-lead", 5, { market: "gb" }),
    ]);
    expect(out.every((d) => !d.notable)).toBe(true);
  });
});

describe("Duffel mapping", () => {
  const seg = (o: string, d: string) => ({ origin: { iata_code: o }, destination: { iata_code: d } });

  it("maps offer totals, stops, durations and sandbox flag", () => {
    const d = mapDuffelOffer(
      {
        id: "off_1", total_amount: "245.10", total_currency: "GBP", live_mode: false, owner: { name: "Duffel Airways" },
        slices: [{ duration: "PT2H30M", segments: [seg("LIS", "MAD"), seg("MAD", "BCN")] }, { duration: "PT2H", segments: [seg("BCN", "LIS")] }],
      },
      { origin: "LIS", destination: "BCN", depart: "2027-01-10", ret: "2027-01-14", input, fetchedAt: "2027-01-01T00:00:00Z" },
    );
    expect(d).toMatchObject({ priceTotal: 245.1, currency: "GBP", stops: 1, durationMinutes: 270, dataKind: "test", carrier: "Duffel Airways", priceIsEstimate: false, priceCoverage: "fare_only", connectionProtection: "unknown", bookingUrl: "", bookingLabel: "Airline checkout unavailable" });
  });

  it("reports the actual airports flown, not the metro code searched", () => {
    const d = mapDuffelOffer(
      { id: "off_2", total_amount: "500.00", total_currency: "USD", live_mode: false, slices: [{ segments: [seg("EWR", "LAX")] }, { segments: [seg("LAX", "JFK")] }] },
      { origin: "NYC", destination: "LAX", depart: "2027-01-10", ret: "2027-01-14", input, fetchedAt: "2027-01-01T00:00:00Z" },
    );
    expect(d).toMatchObject({ origin: "EWR", destination: "LAX", returnOrigin: "LAX", returnDestination: "JFK" });
  });

  it("sends the metro code (NYC) or the single airport (JFK) exactly as chosen", async () => {
    const bodies: { data: { slices: { origin: string; destination: string }[]; passengers: unknown[] } }[] = [];
    vi.stubEnv("DUFFEL_ACCESS_TOKEN", "duffel_test_x");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ data: { offers: [] } }), { status: 200 });
    });
    const { duffelProvider } = await import("./duffel");
    await duffelProvider.search({ ...input, origin: "NYC" }, AbortSignal.timeout(1000));
    await duffelProvider.search({ ...input, origin: "JFK" }, AbortSignal.timeout(1000));
    expect(bodies[0].data.slices).toEqual([
      { origin: "NYC", destination: "BCN", departure_date: "2027-01-10" },
      { origin: "BCN", destination: "NYC", departure_date: "2027-01-14" },
    ]);
    expect(bodies[1].data.slices[0].origin).toBe("JFK");
    expect(bodies[1].data.slices[1].destination).toBe("JFK");
    expect(bodies[0].data.passengers).toHaveLength(2); // one request per metro, 2 adults
  });

  it("parses ISO durations", () => {
    expect(isoDurationToMinutes("P1DT2H5M")).toBe(1565);
    expect(isoDurationToMinutes("garbage")).toBeUndefined();
  });
});

describe("Duffel offer recheck", () => {
  const deal = mk("duffel:off_1", 245.1, { provider: "duffel", dataKind: "test", currency: "GBP", adults: 2 });
  const offer = {
    id: "off_1", live_mode: false, total_amount: "245.10", total_currency: "GBP",
    expires_at: "2999-01-01T00:00:00Z", passengers: [{ id: "pas_1" }, { id: "pas_2" }],
  };

  function mockOffer(data: typeof offer) {
    vi.stubEnv("DUFFEL_ACCESS_TOKEN", "duffel_test_x");
    return vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ data }));
  }

  it("confirms the exact sandbox total with a fresh, read-only offer request", async () => {
    const fetchOffer = mockOffer(offer);

    await expect(refreshDuffelTotal(deal)).resolves.toBe(
      "Sandbox total confirmed at £245.10 for 2 traveller(s). Airline checkout unavailable.",
    );
    expect(fetchOffer).toHaveBeenCalledOnce();
    const [url, request] = fetchOffer.mock.calls[0];
    expect(url).toBe("https://api.duffel.com/air/offers/off_1");
    expect(new Request(url, request).method).toBe("GET");
    expect(request?.body).toBeUndefined();
    expect(request?.cache).toBe("no-store");
  });

  it.each([
    ["amount", { total_amount: "260.00" }, "£260.00"],
    ["currency", { total_currency: "EUR" }, "€245.10"],
  ] as const)("reports a changed %s", async (_field, patch, formatted) => {
    mockOffer({ ...offer, ...patch });
    await expect(refreshDuffelTotal(deal)).resolves.toContain(`Sandbox total changed to ${formatted}`);
  });

  it.each([
    ["expired", { expires_at: "2000-01-01T00:00:00Z" }],
    ["wrong party size", { passengers: [{ id: "pas_1" }] }],
    ["wrong mode", { live_mode: true }],
    ["wrong ID", { id: "off_other" }],
    ["malformed price", { total_amount: "1e3" }],
  ] as const)("rejects a recheck with %s", async (_reason, patch) => {
    mockOffer({ ...offer, ...patch, passengers: "passengers" in patch ? [...patch.passengers] : offer.passengers });
    await expect(refreshDuffelTotal(deal)).rejects.toThrow("Offer no longer valid");
  });

  it("rejects an invalid offer ID before contacting Duffel", async () => {
    const fetchOffer = mockOffer(offer);
    await expect(refreshDuffelTotal({ ...deal, id: "duffel:invalid" })).rejects.toThrow("Offer unavailable");
    expect(fetchOffer).not.toHaveBeenCalled();
  });
});

describe("Travelpayouts airport mapping", () => {
  const row = { origin: "NYC", destination: "PAR", price: 300, departure_at: "2027-01-10T10:00:00+00:00", return_at: "2027-01-14T10:00:00+00:00" };
  it("uses the actual airports, and drops rows that don't name them", () => {
    expect(mapTpRow({ ...row, origin_airport: "EWR", destination_airport: "ORY" }, input, "EUR", "x")).toMatchObject({ origin: "EWR", destination: "ORY", priceTotal: 600, priceIsEstimate: true, priceCoverage: "fare_only", connectionProtection: "unknown" });
    expect(mapTpRow(row, input, "EUR", "x")).toBeNull();
  });

  it("requests an expanded currency and trusts the currency echoed by the API", async () => {
    vi.stubEnv("TRAVELPAYOUTS_TOKEN", "test-token");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      success: true,
      currency: "jpy",
      data: [{ ...row, origin_airport: "LIS", destination_airport: "BCN" }],
    }), { status: 200 }));
    const deals = await travelpayoutsProvider.search({ ...input, currency: "JPY" }, AbortSignal.timeout(1000));
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get("currency")).toBe("jpy");
    expect(deals[0]).toMatchObject({ currency: "JPY", priceTotal: 600 });
  });
});

describe("Travelpayouts window filter", () => {
  const flex: SearchInput = { ...input, dateMode: "flexible", windowStart: "2027-01-05", windowEnd: "2027-01-20", tripMin: 3, tripMax: 5, departDate: undefined, returnDate: undefined };
  it("keeps only fares inside the window and trip length", () => {
    expect(fitsWindow({ departure_at: "2027-01-06T10:00:00+00:00", return_at: "2027-01-10T10:00:00+00:00" }, flex)).toBe(true);
    expect(fitsWindow({ departure_at: "2027-01-06T10:00:00+00:00", return_at: "2027-01-16T10:00:00+00:00" }, flex)).toBe(false);
    expect(fitsWindow({ departure_at: "2027-01-25T10:00:00+00:00", return_at: "2027-01-28T10:00:00+00:00" }, flex)).toBe(false);
  });
});

describe("providerFetch error mapping", () => {
  it.each([
    [429, "rate_limited"],
    [401, "auth"],
    [422, "bad_request"],
    [503, "unavailable"],
  ])("HTTP %s -> %s", async (status, kind) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status }));
    await expect(providerFetch("https://x.test", {}, "P")).rejects.toMatchObject({ kind });
  });

  it("maps timeouts", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(Object.assign(new Error("t"), { name: "TimeoutError" }));
    await expect(providerFetch("https://x.test", {}, "P")).rejects.toMatchObject({ kind: "timeout" });
  });
});

describe("runSearch orchestration", () => {
  it("falls back to clearly labelled demo data when nothing is configured", async () => {
    expect(activeProviders([fake({ configured: () => false })]).demo).toBe(true);
    const out = await runSearch({ ...input, departDate: "2027-02-01", returnDate: "2027-02-05" }, [fake({ configured: () => false })]);
    expect(out.demo).toBe(true);
    expect(out.deals.length).toBeGreaterThan(0);
    expect(out.deals.every((d) => d.dataKind === "sample")).toBe(true);
  });

  it("returns partial results with a notice when one provider fails", async () => {
    const good = fake({ id: "good", name: "Good", search: async () => [mk("g1", 80)] });
    const bad = fake({ id: "bad", name: "Bad", search: async () => { throw new ProviderError("timeout", "Bad took too long to respond"); } });
    const out = await runSearch({ ...input, departDate: "2027-03-01", returnDate: "2027-03-02" }, [good, bad]);
    expect(out.deals.map((d) => d.id)).toEqual(["g1"]);
    expect(out.notices.some((n) => n.message.includes("Bad took too long"))).toBe(true);
    expect(out.notices.some((n) => n.message.includes("partial"))).toBe(true);
  });

  it("skips providers that can't do 'anywhere' and says why", async () => {
    const out = await runSearch({ ...input, destinations: ["ANY"], departDate: "2027-03-03" }, [fake({ name: "NoAny" })]);
    expect(out.deals).toEqual([]);
    expect(out.notices[0].message).toMatch(/anywhere/);
  });

  it("never lets a nearby airport stand in for the one chosen (Duffel treats LAX as a city)", async () => {
    const p = fake({
      id: "wide",
      search: async () => [
        mk("ok", 100, { origin: "LIS", destination: "LAX" }),
        mk("ont", 90, { origin: "LIS", destination: "ONT" }),
        mk("backjfk", 95, { origin: "LIS", destination: "LAX", returnOrigin: "LAX", returnDestination: "OPO" }),
      ],
    });
    const out = await runSearch({ ...input, destinations: ["LAX"], departDate: "2027-03-05" }, [p]);
    expect(out.deals.map((d) => d.id)).toEqual(["ok"]);
    expect(out.notices.some((n) => n.message.startsWith("Hid 2 fares") && n.message.includes("(ONT, OPO)"))).toBe(true);
  });

  it("'All airports' keeps every airport in the metro, including Newark across the state line", async () => {
    const p = fake({
      id: "metro",
      search: async () => [
        mk("ewr", 100, { origin: "EWR", destination: "BCN" }),
        mk("lga", 110, { origin: "LGA", destination: "BCN", returnOrigin: "BCN", returnDestination: "JFK" }),
        mk("swf", 80, { origin: "SWF", destination: "BCN" }),
        mk("ewr", 100, { origin: "EWR", destination: "BCN" }), // duplicate offer
      ],
    });
    const out = await runSearch({ ...input, origin: "NYC", departDate: "2027-03-06" }, [p]);
    expect(out.deals.map((d) => d.id).sort()).toEqual(["ewr", "lga"]);
  });

  it("demo data names real airports for a metro search", async () => {
    const out = await runSearch({ ...input, origin: "NYC", destinations: ["PAR"], departDate: "2027-03-07", returnDate: "2027-03-10" }, [fake({ configured: () => false })]);
    const used = new Set(out.deals.flatMap((d) => [d.origin, d.destination]));
    expect([...used].every((c) => ["JFK", "LGA", "EWR", "CDG", "ORY", "BVA"].includes(c))).toBe(true);
    expect(used.has("NYC") || used.has("PAR")).toBe(false);
  });

  it("reports attempted, failed and skipped sources, and names carriers only from matching live results", async () => {
    const live = fake({
      id: "live",
      name: "Live",
      search: async () => [
        mk("l1", 300, { provider: "live", carrier: "JetBlue" }),
        mk("l2", 320, { provider: "live", carrier: "Delta" }),
        mk("l3", 310, { provider: "live", carrier: "JetBlue" }),
        mk("t1", 200, { provider: "live", dataKind: "test", carrier: "Duffel Airways" }),
        mk("far", 100, { provider: "live", destination: "ONT", carrier: "Elsewhere Air" }), // filtered out
      ],
    });
    const down = fake({ id: "down", name: "Down", search: async () => { throw new ProviderError("auth", "Down rejected the configured credentials"); } });
    const econ = fake({ id: "econ", name: "Econ", kind: "cached", economyOnly: true, search: async () => [mk("c1", 50, { provider: "econ" })] });
    const out = await runSearch({ ...input, cabin: "business", departDate: "2027-03-08", returnDate: "2027-03-12" }, [live, down, econ]);
    const byId = Object.fromEntries(out.coverage.map((c) => [c.id, c]));
    expect(byId.live).toMatchObject({ status: "searched", results: { live: 3, test: 1 }, carriers: ["Delta", "JetBlue"] });
    expect(byId.down).toMatchObject({ status: "failed", reason: "Down rejected the configured credentials", results: {}, carriers: [] });
    expect(byId.econ).toMatchObject({ status: "skipped", results: {}, carriers: [] });
    expect(byId.econ.reason).toMatch(/economy/);
    expect(out.deals.some((d) => d.id === "c1")).toBe(false);
  });

  it("keeps demo coverage separate from live: sample results name no live carriers", async () => {
    const out = await runSearch({ ...input, departDate: "2027-03-09", returnDate: "2027-03-11" }, [fake({ configured: () => false })]);
    expect(out.coverage).toHaveLength(1);
    expect(out.coverage[0]).toMatchObject({ id: "demo", kind: "demo", status: "searched", carriers: [] });
    expect(out.coverage[0].results.sample).toBeGreaterThan(0);
    expect(out.coverage[0].results.live).toBeUndefined();
  });

  it("keeps live offers when cheaper cached leads fill the results limit", async () => {
    const p = fake({ id: "limited", search: async () => [
      ...Array.from({ length: 80 }, (_, i) => mk(`cached-${i}`, 50, { dataKind: "cached" })),
      mk("live", 800, { currency: "USD" }),
    ] });
    const out = await runSearch({ ...input, departDate: "2027-03-10" }, [p]);
    expect(out.deals).toHaveLength(80);
    expect(out.deals[0].id).toBe("live");
    expect(out.notices.some((n) => n.message === "Showing 80 of 81 matching fares.")).toBe(true);
  });

  it("applies budget only to same-currency fares and reports the rest", async () => {
    const p = fake({ id: "cur", search: async () => [mk("e1", 90), mk("e2", 300), mk("u1", 999, { currency: "USD" })] });
    const out = await runSearch({ ...input, maxPrice: 100, departDate: "2027-03-04" }, [p]);
    expect(out.deals.map((d) => d.id).sort()).toEqual(["e1", "u1"]);
    expect(out.notices.some((n) => n.message.includes("another currency"))).toBe(true);
  });
});

describe("runSearch caching", () => {
  const counted = (id: string, deals: () => Deal[] | Promise<Deal[]>) => {
    const search = vi.fn(async () => deals());
    return { p: fake({ id, name: id, search }), search };
  };

  it("reuses one provider fetch for searches that differ only by budget, compare market, region or key order", async () => {
    const a = counted("ca", () => [mk("e1", 90), mk("e2", 300), mk("u1", 999, { currency: "USD" })]);
    const b = counted("cb", () => [mk("e3", 150)]);
    const base = { ...input, departDate: "2027-04-01", returnDate: "2027-04-05" };
    const loose = await runSearch(base, [a.p, b.p]);
    const tight = await runSearch({ maxPrice: 100, ...base, compareMarket: "gb", region: "europe" } as SearchInput, [a.p, b.p]);
    const reordered = await runSearch(Object.fromEntries(Object.entries(base).reverse()) as unknown as SearchInput, [a.p, b.p]);
    expect(a.search).toHaveBeenCalledTimes(1);
    expect(b.search).toHaveBeenCalledTimes(1);
    expect(loose.deals.map((d) => d.id).sort()).toEqual(["e1", "e2", "e3", "u1"]);
    expect(tight.deals.map((d) => d.id).sort()).toEqual(["e1", "u1"]);
    expect(reordered.deals).toHaveLength(4);
    // The budget notice reflects each call's own maxPrice.
    expect(loose.notices.some((n) => n.message.includes("budget"))).toBe(false);
    expect(tight.notices.some((n) => n.message.includes("budget"))).toBe(true);
    // A provider-visible change still fetches again.
    await runSearch({ ...base, adults: 3 }, [a.p, b.p]);
    expect(a.search).toHaveBeenCalledTimes(2);
  });

  it("shares one in-flight fetch between concurrent identical searches", async () => {
    let release!: (d: Deal[]) => void;
    const a = counted("cc", () => new Promise<Deal[]>((r) => (release = r)));
    const q = { ...input, departDate: "2027-04-02", returnDate: "2027-04-06" };
    const both = Promise.all([runSearch(q, [a.p]), runSearch({ ...q }, [a.p])]);
    await Promise.resolve();
    release([mk("x", 100)]);
    const [one, two] = await both;
    expect(a.search).toHaveBeenCalledTimes(1);
    expect(one.deals.map((d) => d.id)).toEqual(["x"]);
    expect(two.deals.map((d) => d.id)).toEqual(["x"]);
  });

  it("doesn't cache a total failure, so a retry after the short backoff asks the provider again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    let fail = true;
    const a = counted("cd", () => {
      if (fail) throw new ProviderError("unavailable", "cd is temporarily unavailable");
      return [mk("ok", 100)];
    });
    const q = { ...input, departDate: "2027-04-03", returnDate: "2027-04-07" };
    const first = await runSearch(q, [a.p]);
    expect(first.deals).toEqual([]);
    expect(first.coverage[0].status).toBe("failed");
    fail = false;
    vi.setSystemTime(Date.now() + 15_001);
    const second = await runSearch(q, [a.p]);
    vi.useRealTimers();
    expect(a.search).toHaveBeenCalledTimes(2);
    expect(second.deals.map((d) => d.id)).toEqual(["ok"]);
  });
});

describe("perTravellerAverage", () => {
  it("averages a party total to cents without changing it, and skips single travellers", () => {
    expect(perTravellerAverage(1010.88, 2)).toBe(505.44);
    expect(perTravellerAverage(1000, 3)).toBe(333.33);
    expect(perTravellerAverage(586.66, 1)).toBeNull();
    expect(perTravellerAverage(Number.NaN, 2)).toBeNull();
  });
});

describe("formatMoney", () => {
  it("formats known and unknown currencies without throwing", () => {
    expect(formatMoney(1234, "EUR")).toBe("€1,234");
    expect(formatMoney(618.68, "USD")).toBe("$618.68"); // provider totals are never rounded
    expect(formatMoney(1367.9, "USD")).toBe("$1,367.90");
    expect(formatMoney(12.5, "ZZZZ")).toBe("12.50 ZZZZ");
  });
});
