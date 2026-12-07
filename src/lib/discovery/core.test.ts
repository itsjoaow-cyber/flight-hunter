import { describe, expect, it, vi } from "vitest";
import { discoveryConfig, type DiscoveryConfig } from "./config";
import type { Candidate, HistorySnapshot, Snapshot } from "./model";
import { planRequests, plannedMonths, slotNumber, slotOf } from "./plan";
import { buildDealRow, dealExpiry } from "./publish";
import { runDiscovery, type DiscoveryDeps } from "./run";
import { collapseHistory, historySignal, nightsBucket, scopeKey, scoreCandidates } from "./score";
import { TP_LIMIT, parseTpResponse, tpUrl } from "./snapshots";
import { decideExceptional, matchLive, parseInsights, serpParams, verifyOutcome } from "./verify";

const NOW = new Date("2026-12-07T06:30:00Z");
const RUN = "00000000-0000-4000-8000-0000000000aa";
const COUNTRY: Record<string, string> = { EWR: "United States", JFK: "United States", BOS: "United States", LIS: "Portugal", MAD: "Spain" };
const countryOf = (c: string) => COUNTRY[c];

function cfg(over: Partial<DiscoveryConfig> = {}): DiscoveryConfig {
  return { ...discoveryConfig({ DISCOVERY_ORIGINS: "EWR", DISCOVERY_DESTINATIONS: "LIS" }), ...over };
}

function snap(over: Partial<Snapshot> = {}): Snapshot {
  return {
    provider: "travelpayouts", origin: "EWR", destination: "LIS", departDate: "2027-01-10", returnDate: "2027-01-17", nights: 7,
    adults: 1, cabin: "economy", currency: "USD", market: "us", priceCoverage: "fare_only", connectionScope: "nonstop", stops: 0,
    price: 400, fetchedAt: NOW.toISOString(), runId: RUN, bookingUrl: "https://www.aviasales.com/search/x", responseId: 0, ...over,
  };
}

/** `n` history points, one per day for `days` days (cycling), all in the default scope. */
function history(prices: number[], days: number, over: Partial<HistorySnapshot> = {}): HistorySnapshot[] {
  return prices.map((price, i) => ({
    ...snap(), price, departDate: `2027-01-${String(10 + (i % 10)).padStart(2, "0")}`, returnDate: `2027-01-${String(17 + (i % 10)).padStart(2, "0")}`,
    fetchedAt: new Date(NOW.getTime() - (1 + (i % days)) * 86_400_000).toISOString(), runId: "older-run", ...over,
  }));
}

describe("config", () => {
  it("is off and empty by default", () => {
    const c = discoveryConfig({});
    expect(c).toMatchObject({ enabled: false, origins: [], destinations: [], monthsAhead: 2, tpRequestsPerRun: 12, candidatesPerRun: 3, verifiedTtlMinutes: 180, minHistory: 8, dropPct: 20, currency: "USD", market: "us" });
  });
  it("turns on only with the exact value 1 and caps origins and destinations", () => {
    expect(discoveryConfig({ DISCOVERY_ENABLED: "true" }).enabled).toBe(false);
    expect(discoveryConfig({ DISCOVERY_ENABLED: "1" }).enabled).toBe(true);
    const c = discoveryConfig({ DISCOVERY_ORIGINS: "ewr, JFK,BOS,xx", DISCOVERY_DESTINATIONS: "LIS,EWR,MAD,LIS" });
    expect(c.origins).toEqual(["EWR", "JFK"]);
    expect(c.destinations).toEqual(["LIS", "MAD"]);
  });
  it("falls back to safe defaults on bad values", () => {
    const c = discoveryConfig({ DISCOVERY_TP_REQUESTS_PER_RUN: "999", DISCOVERY_CANDIDATES_PER_RUN: "-1", DISCOVERY_DROP_PCT: "x", DISCOVERY_CURRENCY: "XYZ", DISCOVERY_MARKET: "zz" });
    expect(c).toMatchObject({ tpRequestsPerRun: 12, candidatesPerRun: 3, dropPct: 20, currency: "USD", market: "us" });
  });
});

describe("plan", () => {
  it("uses the UTC date and hour as the slot and rotates every 6 hours", () => {
    expect(slotOf(NOW)).toBe("2026-12-07T06");
    expect(slotNumber(new Date("1970-01-01T05:59:59Z"))).toBe(0);
    expect(slotNumber(new Date("1970-01-01T06:00:00Z"))).toBe(1);
  });
  it("starts with the month of the earliest allowed departure", () => {
    expect(plannedMonths(new Date("2026-12-28T00:00:00Z"), 2)).toEqual(["2027-01", "2027-02"]);
    expect(plannedMonths(NOW, 2)).toEqual(["2026-12", "2027-01"]);
  });
  it("takes a rotating slice of origin × destination × month", () => {
    const c = cfg({ origins: ["EWR", "JFK"], destinations: ["LIS", "MAD"], monthsAhead: 2, tpRequestsPerRun: 3 });
    const a = planRequests(c, NOW);
    const b = planRequests(c, new Date(NOW.getTime() + 6 * 3_600_000));
    expect(a).toHaveLength(3);
    expect(b).toHaveLength(3);
    expect(a).not.toEqual(b);
    // Over enough runs every request is planned.
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) for (const r of planRequests(c, new Date(NOW.getTime() + i * 6 * 3_600_000))) seen.add(`${r.origin}${r.destination}${r.month}`);
    expect(seen.size).toBe(8);
    expect(planRequests(cfg({ tpRequestsPerRun: 0 }), NOW)).toEqual([]);
    expect(planRequests(cfg({ origins: [] }), NOW)).toEqual([]);
  });
});

describe("Travelpayouts snapshots", () => {
  const req = { origin: "EWR", destination: "LIS", month: "2027-01" };
  const ctx = { req, cfg: { currency: "USD", market: "us" }, now: NOW, runId: RUN, responseId: 2, countryOf, marker: "m1" };
  const row = (over: Record<string, unknown> = {}) => ({
    origin: "NYC", destination: "LIS", origin_airport: "EWR", destination_airport: "LIS", price: 398, airline: "TP",
    departure_at: "2027-01-10T19:00:00-05:00", return_at: "2027-01-17T11:00:00+00:00", transfers: 0, return_transfers: 0, link: "/search/NYC1001LIS17011", ...over,
  });

  it("asks per destination, nonstop round trips, with limit=100 explicitly", () => {
    const u = new URL(tpUrl(req, { currency: "USD" }));
    expect(u.pathname).toBe("/aviasales/v3/prices_for_dates");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ origin: "EWR", destination: "LIS", departure_at: "2027-01", one_way: "false", direct: "true", currency: "usd", sorting: "price", limit: "100" });
    expect(u.searchParams.has("token")).toBe(false);
  });

  it("maps a good row to a cached, fare-only, nonstop snapshot with the affiliate marker", () => {
    const { snapshots, truncated } = parseTpResponse({ currency: "usd", data: [row()] }, ctx);
    expect(truncated).toBe(false);
    expect(snapshots).toEqual([expect.objectContaining({ origin: "EWR", destination: "LIS", departDate: "2027-01-10", returnDate: "2027-01-17", nights: 7, price: 398, priceCoverage: "fare_only", connectionScope: "nonstop", responseId: 2 })]);
    expect(new URL(snapshots[0].bookingUrl).searchParams.get("marker")).toBe("m1");
  });

  it("drops domestic, city-code, too-soon, too-short, connecting, expired, off-route and non-Aviasales rows", () => {
    const bad = [
      row({ destination_airport: "BOS" }), // domestic
      row({ origin_airport: undefined }), // city code only
      row({ departure_at: "2026-12-10", return_at: "2026-12-17" }), // under 7 days ahead
      row({ return_at: "2027-01-11" }), // 1 night
      row({ return_at: "2027-02-10" }), // 31 nights
      row({ transfers: 1 }),
      row({ return_transfers: 1 }),
      row({ expires_at: "2026-12-07T06:00:00Z" }),
      row({ destination_airport: "MAD" }), // not the planned route
      row({ link: "https://evil.example/x" }),
      row({ price: 0 }),
      row({ return_at: undefined }),
      row({ transfers: undefined }), // a missing field is not evidence of nonstop
      row({ return_transfers: undefined }),
    ];
    expect(parseTpResponse({ currency: "usd", data: bad }, ctx).snapshots).toEqual([]);
  });

  it("flags a full response as truncated and never converts another currency", () => {
    expect(parseTpResponse({ currency: "usd", data: Array.from({ length: TP_LIMIT }, () => row()) }, ctx).truncated).toBe(true);
    expect(parseTpResponse({ currency: "eur", data: [row()] }, ctx)).toMatchObject({ snapshots: [], currencyMismatch: true });
  });
});

describe("scope and history", () => {
  it("buckets nights and builds a scope that includes every comparability field", () => {
    expect([2, 3, 5, 6, 9, 10, 14, 15, 21, 22].map(nightsBucket)).toEqual([null, "3-5", "3-5", "6-9", "6-9", "10-14", "10-14", "15-21", "15-21", null]);
    expect(scopeKey(snap())).toBe("EWR|LIS|rt|2027-01|6-9|1|economy|USD|us|cached|fare_only|nonstop");
    expect(scopeKey(snap({ currency: "EUR" }))).not.toBe(scopeKey(snap()));
    expect(scopeKey(snap({ connectionScope: "unknown" }))).not.toBe(scopeKey(snap()));
  });

  it("collapses to the cheapest price per date pair per UTC day, excluding the current run and other scopes", () => {
    const scope = scopeKey(snap())!;
    const day1 = "2026-12-01T05:00:00Z";
    const rows: HistorySnapshot[] = [
      { ...snap(), price: 500, fetchedAt: day1, runId: "a" },
      { ...snap(), price: 450, fetchedAt: "2026-12-01T18:00:00Z", runId: "b" }, // same pair, same day: only the cheapest counts
      { ...snap(), price: 300, fetchedAt: "2026-12-06T05:00:00Z", runId: RUN }, // current run: excluded
      { ...snap(), price: 100, fetchedAt: day1, runId: "a", currency: "EUR" }, // other scope
      { ...snap(), price: 100, fetchedAt: "2026-09-01T00:00:00Z", runId: "a" }, // older than 60 days
      { ...snap(), price: 520, fetchedAt: "2026-12-02T05:00:00Z", runId: "c" },
    ];
    expect(collapseHistory(rows, scope, { excludeRunId: RUN, now: NOW })).toEqual({ points: [450, 520], days: 2 });
  });

  it("S1 needs 8 points over 5 distinct days and a 20% drop below the median", () => {
    const c = { minHistory: 8, dropPct: 20 };
    const eight = Array(8).fill(500);
    expect(historySignal(400, { points: eight, days: 5 }, c)).toEqual({ points: 8, days: 5, median: 500, percentBelow: 20 });
    expect(historySignal(401, { points: eight, days: 5 }, c)).toBeNull();
    expect(historySignal(300, { points: eight, days: 4 }, c)).toBeNull();
    expect(historySignal(300, { points: Array(7).fill(500), days: 7 }, c)).toBeNull();
  });
});

describe("scoreCandidates", () => {
  const base = { cfg: { minHistory: 8, dropPct: 20 }, runId: RUN, now: NOW, truncated: new Set<number>() };
  /** A response with 5 date pairs: one cheap, four at 600. */
  const response = (cheap = 400, id = 0) => [
    snap({ price: cheap, responseId: id }),
    ...[11, 12, 13, 14].map((d) => snap({ departDate: `2027-01-${d}`, returnDate: `2027-01-${d + 7}`, price: 600, responseId: id })),
  ];
  const hist = history(Array(10).fill(600), 6);

  it("needs both signals: history and same-response cohort", () => {
    const out = scoreCandidates(response(), hist, base);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ snapshot: { price: 400 }, history: { points: 10, days: 6, median: 600, percentBelow: 33 }, cohort: { dates: 5, median: 600 } });
    expect(out[0].dealKey).toBe(`${scopeKey(snap())}|2027-01-10|2027-01-17`);
  });

  it("gives nothing without enough history, a truncated response, too few dates, or a connecting fare", () => {
    expect(scoreCandidates(response(), history(Array(10).fill(600), 4), base)).toEqual([]);
    expect(scoreCandidates(response(), hist, { ...base, truncated: new Set([0]) })).toEqual([]);
    expect(scoreCandidates(response().slice(0, 4), hist, base)).toEqual([]);
    const connecting = response().map((s) => ({ ...s, connectionScope: "unknown" as const, stops: 1 }));
    expect(scoreCandidates(connecting, history(Array(10).fill(600), 6, { connectionScope: "unknown" }), base)).toEqual([]);
  });

  it("does not count the current run's own snapshots as history", () => {
    const own = history(Array(10).fill(600), 6, { runId: RUN });
    expect(scoreCandidates(response(), own, base)).toEqual([]);
  });

  it("ranks by percent below the history median", () => {
    const other = response(300, 1).map((s) => ({ ...s, destination: "MAD" }));
    const out = scoreCandidates([...response(), ...other], [...hist, ...history(Array(10).fill(600), 6, { destination: "MAD" })], base);
    expect(out.map((c) => c.snapshot.destination)).toEqual(["MAD", "LIS"]);
  });
});

function candidate(price = 400): Candidate {
  return { snapshot: snap({ price }), scope: scopeKey(snap())!, dealKey: "k", history: { points: 10, days: 6, median: 600, percentBelow: 33 }, cohort: { dates: 5, median: 600 } };
}

const serpBody = (price: number, over: Record<string, unknown> = {}) => ({
  search_parameters: { currency: "USD", adults: 1 },
  best_flights: [{ price, flights: [{ departure_airport: { id: "EWR" }, arrival_airport: { id: "LIS" }, travel_class: "Economy" }] }],
  other_flights: [
    { price: price - 50, flights: [{ departure_airport: { id: "EWR" }, arrival_airport: { id: "MAD" } }, { departure_airport: { id: "MAD" }, arrival_airport: { id: "LIS" } }] },
    { price: price - 60, flights: [{ departure_airport: { id: "JFK" }, arrival_airport: { id: "LIS" } }] },
  ],
  ...over,
});

describe("live verification", () => {
  it("asks for the exact nonstop round trip with no booking references", () => {
    const p = serpParams(candidate());
    expect(p).toEqual({ engine: "google_flights", departure_id: "EWR", arrival_id: "LIS", outbound_date: "2027-01-10", return_date: "2027-01-17", type: "1", adults: "1", currency: "USD", gl: "us", travel_class: "1", stops: "1" });
    expect(Object.keys(p).some((k) => /token/.test(k))).toBe(false);
  });

  it("matches only a nonstop between the same airports, in the same currency and party", () => {
    expect(matchLive(serpBody(390), candidate(), "t")).toEqual({ price: 390, isEstimate: true, checkedAt: "t", priceCoverage: "fare_only", insights: undefined });
    expect(matchLive(serpBody(390, { search_parameters: { currency: "EUR", adults: 1 } }), candidate(), "t")).toBeNull();
    expect(matchLive(serpBody(390, { search_parameters: { currency: "USD", adults: 2 } }), candidate(), "t")).toBeNull();
    expect(matchLive({ ...serpBody(390), best_flights: [] }, candidate(), "t")).toBeNull();
  });

  it("parses Google insights tolerantly", () => {
    expect(parseInsights({ price_insights: { price_level: "low", typical_price_range: [520, 690] } })).toEqual({ level: "low", typicalLow: 520, typicalHigh: 690 });
    expect(parseInsights({ price_insights: { price_level: "weird", typical_price_range: [700, 500] } })).toBeUndefined();
    expect(parseInsights({})).toBeUndefined();
  });

  it("verified within 10% of the cached price, stale above, not found without a match", () => {
    const c = candidate(400);
    expect(verifyOutcome(c, matchLive(serpBody(440), c, "t")).kind).toBe("verified");
    expect(verifyOutcome(c, matchLive(serpBody(441), c, "t")).kind).toBe("stale");
    expect(verifyOutcome(c, null).kind).toBe("not_found");
  });

  it("exceptional only when verified at or below the cached price, and rated low when insights exist", () => {
    const c = candidate(400);
    const at = (price: number, level?: "low" | "typical" | "high") =>
      decideExceptional(verifyOutcome(c, { price, isEstimate: true, checkedAt: "t", priceCoverage: "fare_only", insights: level ? { level } : undefined }), c);
    expect(at(400)).toEqual({ exceptional: true, liveRule: "le_cached" });
    expect(at(390, "low")).toEqual({ exceptional: true, liveRule: "le_cached" });
    expect(at(401)).toEqual({ exceptional: false, liveRule: null }); // verified, but above cached: no badge in v1
    expect(at(390, "typical").exceptional).toBe(false);
    expect(at(390, "high").exceptional).toBe(false);
    expect(decideExceptional({ kind: "not_found" }, c).exceptional).toBe(false);
  });
});

describe("publish", () => {
  const ctx = { now: NOW, runId: RUN, allowCached: false };

  it("expires at the earliest of provider expiry, departure − 3 days, and first seen + 72 h", () => {
    const c = candidate();
    expect(dealExpiry(c, NOW).toISOString()).toBe("2026-12-10T06:30:00.000Z");
    c.snapshot.providerExpiresAt = "2026-12-08T00:00:00.000Z";
    expect(dealExpiry(c, NOW).toISOString()).toBe("2026-12-08T00:00:00.000Z");
    const soon = { ...candidate(), snapshot: snap({ departDate: "2026-12-12", returnDate: "2026-12-19" }) };
    expect(dealExpiry(soon, NOW).toISOString()).toBe("2026-12-09T00:00:00.000Z");
  });

  it("publishes verified rows with separate cached and live prices", () => {
    const c = candidate(400);
    const row = buildDealRow(c, { kind: "verified", live: { price: 390, isEstimate: true, checkedAt: "2026-12-07T06:31:00Z", priceCoverage: "fare_only", insights: { level: "low", typicalLow: 520, typicalHigh: 690 } } }, ctx);
    expect(row).toMatchObject({ status: "verified", published: true, exceptional: true, live_rule: "le_cached", cached_price: 400, live_price: 390, live_price_is_estimate: true, google_price_level: "low", history_median: 600, cached_percent_below: 33 });
  });

  it("never publishes stale or not-found rows, and never keeps a stale live price", () => {
    const stale = buildDealRow(candidate(), { kind: "stale", live: { price: 500, isEstimate: true, checkedAt: "t", priceCoverage: "fare_only" } }, { ...ctx, allowCached: true });
    expect(stale).toMatchObject({ status: "stale", published: false, exceptional: false, live_price: null, live_checked_at: null });
    expect(buildDealRow(candidate(), { kind: "not_found" }, { ...ctx, allowCached: true })).toMatchObject({ status: "stale", published: false });
  });

  it("publishes unverified rows as cached only when allowed", () => {
    expect(buildDealRow(candidate(), { kind: "unverified" }, ctx)).toMatchObject({ status: "cached", published: false, exceptional: false, live_price: null });
    expect(buildDealRow(candidate(), { kind: "unverified" }, { ...ctx, allowCached: true })).toMatchObject({ status: "cached", published: true });
  });
});

describe("runDiscovery (mocked I/O)", () => {
  /** A Travelpayouts body for EWR→LIS in January with one cheap pair among five. */
  const tpBody = {
    currency: "usd",
    data: [10, 11, 12, 13, 14].map((d, i) => ({
      origin_airport: "EWR", destination_airport: "LIS", price: i === 0 ? 400 : 600, departure_at: `2027-01-${d}`, return_at: `2027-01-${d + 7}`, transfers: 0, return_transfers: 0,
    })),
  };

  /** Two qualifying date pairs: 400 and 410 among 600s. */
  const tpBodyTwoDeals = {
    currency: "usd",
    data: [10, 11, 12, 13, 14, 15].map((d, i) => ({
      origin_airport: "EWR", destination_airport: "LIS", price: i === 0 ? 400 : i === 1 ? 410 : 600, departure_at: `2027-01-${d}`, return_at: `2027-01-${d + 7}`, transfers: 0, return_transfers: 0,
    })),
  };

  function deps(over: Partial<Record<keyof DiscoveryDeps, ReturnType<typeof vi.fn>>> = {}) {
    const defaults = {
      fetchTp: vi.fn<DiscoveryDeps["fetchTp"]>(async () => tpBody),
      serpSearch: vi.fn<DiscoveryDeps["serpSearch"]>(async () => serpBody(390)),
      loadHistory: vi.fn<DiscoveryDeps["loadHistory"]>(async () => history(Array(10).fill(600), 6)),
      saveSnapshots: vi.fn<DiscoveryDeps["saveSnapshots"]>(async () => {}),
      existingDeals: vi.fn<DiscoveryDeps["existingDeals"]>(async () => new Map()),
      refreshCached: vi.fn<DiscoveryDeps["refreshCached"]>(async () => {}),
      upsertDeals: vi.fn<DiscoveryDeps["upsertDeals"]>(async () => {}),
      expireDeals: vi.fn<DiscoveryDeps["expireDeals"]>(async () => {}),
      pruneSnapshots: vi.fn<DiscoveryDeps["pruneSnapshots"]>(async () => {}),
      countryOf,
    };
    return { ...defaults, ...over } as typeof defaults;
  }
  const run = (d: DiscoveryDeps, over: Partial<DiscoveryConfig> = {}, allowCached = false) =>
    runDiscovery(d, { cfg: cfg({ monthsAhead: 1, tpRequestsPerRun: 1, ...over }), now: new Date("2026-12-28T06:00:00Z"), runId: RUN, allowCached, clock: () => NOW });

  it("generates, scores, verifies, publishes, expires and prunes", async () => {
    const d = deps();
    const s = await run(d);
    expect(s).toEqual({ status: "ok", reason: null, tpRequests: 1, serpRequests: 1, candidates: 1, verified: 1, published: 1, failures: 0 });
    expect(d.expireDeals).toHaveBeenCalledTimes(1);
    expect(d.saveSnapshots.mock.calls[0][0]).toHaveLength(5);
    expect(d.loadHistory).toHaveBeenCalledWith([{ origin: "EWR", destination: "LIS" }], expect.any(Date));
    expect(d.upsertDeals.mock.calls[0][0]).toEqual([expect.objectContaining({ status: "verified", published: true, exceptional: true, cached_price: 400, live_price: 390 })]);
    expect(d.pruneSnapshots).toHaveBeenCalledWith(new Date("2026-09-29T06:00:00Z"));
    expect(new URL(d.fetchTp.mock.calls[0][0]).searchParams.get("limit")).toBe("100");
  });

  it("skips with no routes and calls nothing", async () => {
    const d = deps();
    expect(await run(d, { origins: [] })).toMatchObject({ status: "skipped", reason: "no_routes" });
    expect(d.fetchTp).not.toHaveBeenCalled();
    expect(d.expireDeals).not.toHaveBeenCalled();
  });

  it("verifies at most candidatesPerRun; with 0 nothing is verified and cached rows stay unpublished by default", async () => {
    const d = deps();
    const s = await run(d, { candidatesPerRun: 0 });
    expect(d.serpSearch).not.toHaveBeenCalled();
    expect(s).toMatchObject({ verified: 0, published: 0, candidates: 1 });
    expect(d.upsertDeals.mock.calls[0][0]).toEqual([expect.objectContaining({ status: "cached", published: false })]);
    const allowed = deps();
    expect(await run(allowed, { candidatesPerRun: 0 }, true)).toMatchObject({ published: 1 });
  });

  it("stops generating at a Travelpayouts budget refusal and reports partial", async () => {
    const d = deps({ fetchTp: vi.fn(async () => Promise.reject({ kind: "rate_limited" })) });
    const s = await run(d, { destinations: ["LIS", "MAD"], tpRequestsPerRun: 2 });
    expect(d.fetchTp).toHaveBeenCalledTimes(1);
    expect(s).toMatchObject({ status: "partial", reason: "budget_tp", tpRequests: 0, candidates: 0 });
    expect(d.saveSnapshots).not.toHaveBeenCalled();
  });

  it("stops verifying at a SerpApi budget refusal; remaining candidates stay unverified", async () => {
    const d = deps({ serpSearch: vi.fn(async () => Promise.reject({ kind: "rate_limited" })) });
    const s = await run(d);
    expect(s).toMatchObject({ status: "partial", reason: "budget_verify", serpRequests: 0, verified: 0, published: 0 });
    expect(d.upsertDeals.mock.calls[0][0]).toEqual([expect.objectContaining({ status: "cached", published: false })]);
  });

  it("stops verifying at a timeout or unavailable error too (design §3.4)", async () => {
    for (const kind of ["timeout", "unavailable"]) {
      const serpSearch = vi.fn(async () => Promise.reject({ kind }));
      const d = deps({ serpSearch, fetchTp: vi.fn(async () => tpBodyTwoDeals) });
      const s = await run(d, { candidatesPerRun: 3 });
      expect(s.candidates).toBe(2);
      expect(serpSearch).toHaveBeenCalledTimes(1);
      expect(s).toMatchObject({ status: "partial", reason: "verify_unavailable", failures: 1, verified: 0 });
    }
  });

  it("keeps an existing verified deal (live columns, published) when a later run cannot verify it", async () => {
    const first = new Date("2026-12-26T06:00:00Z");
    const d = deps({
      serpSearch: vi.fn(async () => Promise.reject({ kind: "rate_limited" })),
      existingDeals: vi.fn(async (keys: string[]) => new Map(keys.map((k) => [k, { firstSeenAt: first, status: "verified" as const, livePrice: 390 }]))),
    });
    const s = await run(d);
    expect(d.upsertDeals).not.toHaveBeenCalled();
    const [refresh] = d.refreshCached.mock.calls[0][0];
    expect(refresh).toMatchObject({ cached_price: 400, expires_at: "2026-12-29T06:00:00.000Z", run_id: RUN });
    for (const k of ["status", "published", "live_price", "live_checked_at", "exceptional", "live_rule", "google_price_level"]) expect(refresh).not.toHaveProperty(k);
    expect(s.published).toBe(1);
  });

  describe("re-checks a kept live price against a falling cached price", () => {
    /** Same body, with the cheap pair at `cheap`. */
    const bodyWith = (cheap: number) => ({ ...tpBody, data: tpBody.data.map((row, i) => (i === 0 ? { ...row, price: cheap } : row)) });
    const keep = (livePrice: number, cheap: number) =>
      deps({
        fetchTp: vi.fn(async () => bodyWith(cheap)),
        serpSearch: vi.fn(async () => Promise.reject({ kind: "rate_limited" })),
        existingDeals: vi.fn(async (keys: string[]) => new Map(keys.map((k) => [k, { firstSeenAt: new Date("2026-12-27T06:00:00Z"), status: "verified" as const, livePrice }]))),
      });

    it("live 390 was exceptional against cached 398; cached falls to 350, so the deal becomes stale and unpublished", async () => {
      const d = keep(390, 350);
      const s = await run(d);
      expect(d.refreshCached).not.toHaveBeenCalled();
      expect(d.upsertDeals.mock.calls[0][0]).toEqual([expect.objectContaining({ status: "stale", published: false, exceptional: false, live_rule: null, live_price: null, cached_price: 350 })]);
      expect(s.published).toBe(0);
    });

    it("cached falls just below live (within 10%): stays verified but loses the Exceptional badge", async () => {
      const d = keep(390, 380);
      await run(d);
      expect(d.upsertDeals).not.toHaveBeenCalled();
      const [refresh] = d.refreshCached.mock.calls[0][0];
      expect(refresh).toMatchObject({ cached_price: 380, exceptional: false, live_rule: null });
      expect(refresh).not.toHaveProperty("status");
      expect(refresh).not.toHaveProperty("published");
    });

    it("cached stays at or above live: the badge is left alone", async () => {
      const [refresh] = (await (async () => {
        const d = keep(390, 395);
        await run(d);
        return d.refreshCached.mock.calls[0][0];
      })());
      expect(refresh).toMatchObject({ cached_price: 395 });
      expect(refresh).not.toHaveProperty("exceptional");
    });
  });

  it("spends no recheck and writes nothing for a deal past first seen + 72 h", async () => {
    const d = deps({
      existingDeals: vi.fn(async (keys: string[]) => new Map(keys.map((k) => [k, { firstSeenAt: new Date("2026-12-25T05:59:00Z"), status: "verified" as const, livePrice: 390 }]))),
    });
    const s = await run(d);
    expect(d.existingDeals).toHaveBeenCalledTimes(1);
    expect(d.serpSearch).not.toHaveBeenCalled();
    expect(d.upsertDeals).not.toHaveBeenCalled();
    expect(d.refreshCached).not.toHaveBeenCalled();
    expect(s).toMatchObject({ candidates: 0, serpRequests: 0, published: 0 });
  });

  it("still replaces an existing verified deal when the recheck finds the fare gone", async () => {
    const d = deps({
      serpSearch: vi.fn(async () => serpBody(700)),
      existingDeals: vi.fn(async (keys: string[]) => new Map(keys.map((k) => [k, { firstSeenAt: new Date("2026-12-27T06:00:00Z"), status: "verified" as const, livePrice: 390 }]))),
    });
    await run(d);
    expect(d.refreshCached).not.toHaveBeenCalled();
    expect(d.upsertDeals.mock.calls[0][0]).toEqual([expect.objectContaining({ status: "stale", published: false, live_price: null })]);
  });

  it("stops after a rejected credential and keeps going past ordinary Travelpayouts failures", async () => {
    const auth = deps({ serpSearch: vi.fn(async () => Promise.reject({ kind: "auth" })) });
    expect(await run(auth)).toMatchObject({ status: "partial", reason: "provider_auth", failures: 1 });
    const flaky = deps({ fetchTp: vi.fn().mockRejectedValueOnce({ kind: "timeout" }).mockResolvedValue(tpBody) });
    const s = await run(flaky, { destinations: ["LIS", "MAD"], tpRequestsPerRun: 2 });
    expect(flaky.fetchTp).toHaveBeenCalledTimes(2);
    expect(s).toMatchObject({ status: "partial", reason: null, failures: 1, tpRequests: 2 });
  });

  it("does not publish a stale fare", async () => {
    const d = deps({ serpSearch: vi.fn(async () => serpBody(700)) });
    expect(await run(d)).toMatchObject({ verified: 0, published: 0 });
    expect(d.upsertDeals.mock.calls[0][0]).toEqual([expect.objectContaining({ status: "stale", published: false, live_price: null })]);
  });

  it("keeps the first-seen time when computing expiry", async () => {
    const first = new Date("2026-12-26T06:00:00Z");
    const d = deps({ existingDeals: vi.fn(async (keys: string[]) => new Map(keys.map((k) => [k, { firstSeenAt: first, status: "cached" as const }]))) });
    await run(d);
    expect(d.upsertDeals.mock.calls[0][0][0].expires_at).toBe("2026-12-29T06:00:00.000Z");
  });
});
