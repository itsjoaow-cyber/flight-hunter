import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DiscoveryDealRecord } from "@/lib/discovery/types";
import { publishCachedAllowed } from "@/lib/discovery/visibility";
import { DISCOVERY_COLUMNS, memoryDiscoveryDeals, readDiscoveryDeals, toDiscoveryDeal, type DiscoveryDealRow } from "./discovery";
import { can } from "./policy";

const createClient = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({ createClient }));

const NOW = Date.parse("2026-12-07T12:00:00Z");
const later = "2026-12-08T12:00:00Z";
const earlier = "2026-12-07T11:00:00Z";

function record(over: Partial<DiscoveryDealRecord> = {}): DiscoveryDealRecord {
  return {
    id: over.scopeKey ?? "k", scopeKey: "k", origin: "EWR", destination: "LIS", departDate: "2027-01-10", returnDate: "2027-01-17",
    adults: 1, cabin: "economy", currency: "USD", market: "us", stops: 0, status: "verified", exceptional: false,
    cached: { price: 398, fetchedAt: "2026-12-07T09:00:00Z", priceCoverage: "fare_only", bookingUrl: "https://www.aviasales.com/x" },
    live: { price: 390, isEstimate: true, checkedAt: "2026-12-07T11:50:00Z", priceCoverage: "fare_only" },
    firstSeenAt: "2026-12-07T09:00:00Z", updatedAt: "2026-12-07T11:50:00Z", expiresAt: later, published: true,
    ...over,
  };
}

describe("can.viewDiscoveryDeal (mirrors discovery_deals_public_read)", () => {
  it("shows published, unexpired verified deals", () => {
    expect(can.viewDiscoveryDeal(record(), NOW, false)).toBe(true);
  });
  it("hides unpublished, expired, stale and expired-status rows", () => {
    expect(can.viewDiscoveryDeal(record({ published: false }), NOW, true)).toBe(false);
    expect(can.viewDiscoveryDeal(record({ expiresAt: earlier }), NOW, true)).toBe(false);
    expect(can.viewDiscoveryDeal(record({ expiresAt: new Date(NOW).toISOString() }), NOW, true)).toBe(false);
    expect(can.viewDiscoveryDeal(record({ status: "stale" }), NOW, true)).toBe(false);
    expect(can.viewDiscoveryDeal(record({ status: "expired" }), NOW, true)).toBe(false);
  });
  it("shows cached-only deals only when the app allows them", () => {
    expect(can.viewDiscoveryDeal(record({ status: "cached", live: undefined }), NOW, false)).toBe(false);
    expect(can.viewDiscoveryDeal(record({ status: "cached", live: undefined }), NOW, true)).toBe(true);
  });
});

describe("publishCachedAllowed", () => {
  it("is off unless the value is exactly 1", () => {
    expect(publishCachedAllowed({})).toBe(false);
    for (const v of ["0", "", "true", "yes", "2"]) expect(publishCachedAllowed({ DISCOVERY_PUBLISH_CACHED: v })).toBe(false);
    expect(publishCachedAllowed({ DISCOVERY_PUBLISH_CACHED: "1" })).toBe(true);
    expect(publishCachedAllowed({ DISCOVERY_PUBLISH_CACHED: " 1 " })).toBe(true);
  });
});

describe("memoryDiscoveryDeals", () => {
  it("filters by the policy, orders exceptional then verified then newest, and never exposes the published flag", () => {
    const rows = [
      record({ scopeKey: "old-verified", id: "1", updatedAt: "2026-12-07T08:00:00Z" }),
      record({ scopeKey: "exceptional", id: "2", exceptional: true, liveRule: "le_cached", updatedAt: "2026-12-07T07:00:00Z" }),
      record({ scopeKey: "cached", id: "3", status: "cached", live: undefined, updatedAt: "2026-12-07T11:59:00Z" }),
      record({ scopeKey: "hidden", id: "4", published: false }),
      record({ scopeKey: "new-verified", id: "5", updatedAt: "2026-12-07T10:00:00Z" }),
    ];
    const shown = memoryDiscoveryDeals(rows, NOW, true);
    expect(shown.map((d) => d.scopeKey)).toEqual(["exceptional", "new-verified", "old-verified", "cached"]);
    expect(shown.every((d) => !("published" in d))).toBe(true);
    expect(memoryDiscoveryDeals(rows, NOW, false).map((d) => d.scopeKey)).not.toContain("cached");
  });
});

function row(over: Partial<DiscoveryDealRow> = {}): DiscoveryDealRow {
  return {
    id: "1", scope_key: "k", origin: "EWR", destination: "LIS", depart_date: "2027-01-10", return_date: "2027-01-17", adults: 1, cabin: "economy",
    currency: "USD", market: "us", stops: 0, carrier: "TP",
    cached_price: "398.00", cached_fetched_at: "2026-12-07T09:00:00Z", cached_price_coverage: "fare_only", cached_booking_url: "https://www.aviasales.com/x",
    live_price: "390.00", live_price_is_estimate: true, live_checked_at: "2026-12-07T11:50:00Z", live_price_coverage: "fare_only",
    google_price_level: "low", google_typical_low: "520.00", google_typical_high: "690.00",
    history_points: 12, history_days: 6, history_median: "600.00", cached_percent_below: 34, live_rule: "le_cached",
    status: "verified", exceptional: true, first_seen_at: "2026-12-07T09:00:00Z", updated_at: "2026-12-07T11:50:00Z", expires_at: later,
    ...over,
  };
}

describe("toDiscoveryDeal", () => {
  it("keeps cached and live prices separate and converts numerics", () => {
    const d = toDiscoveryDeal(row());
    expect(d.cached).toEqual({ price: 398, fetchedAt: "2026-12-07T09:00:00Z", priceCoverage: "fare_only", bookingUrl: "https://www.aviasales.com/x" });
    expect(d.live).toMatchObject({ price: 390, isEstimate: true, googlePriceLevel: "low", googleTypicalLow: 520, googleTypicalHigh: 690 });
    expect(d.history).toEqual({ points: 12, days: 6, median: 600, percentBelow: 34 });
    expect(d.exceptional).toBe(true);
  });
  it("never reports a cached-only row as exceptional or live", () => {
    const d = toDiscoveryDeal(row({ status: "cached", live_price: null, live_checked_at: null, live_price_is_estimate: null, live_price_coverage: null }));
    expect(d.live).toBeUndefined();
    expect(d.exceptional).toBe(false);
  });
});

function fakeClient(result: { data: unknown; error: { code: string } | null }) {
  const calls: Record<string, unknown[]> = {};
  const q: Record<string, (...a: unknown[]) => unknown> = {};
  const orders: unknown[][] = [];
  for (const m of ["select", "in", "gt"]) q[m] = (...a: unknown[]) => ((calls[m] = a), q);
  q.order = (...a: unknown[]) => (orders.push(a), (calls.order = orders), q);
  q.limit = (...a: unknown[]) => ((calls.limit = a), Promise.resolve(result));
  const from = vi.fn(() => q);
  return { client: { from } as never, calls, from };
}

describe("readDiscoveryDeals", () => {
  it("selects only the granted public columns", () => {
    const cols = DISCOVERY_COLUMNS.split(",");
    expect(cols).not.toContain("run_id");
    expect(cols).not.toContain("published");
    expect(cols).toContain("cached_price");
    expect(cols).toContain("live_checked_at");
  });
  it("asks only for verified rows unless cached cards are allowed, and filters expiry", async () => {
    const { client, calls, from } = fakeClient({ data: [row()], error: null });
    const deals = await readDiscoveryDeals(client, NOW, false);
    expect(from).toHaveBeenCalledWith("discovery_deals");
    expect(calls.select).toEqual([DISCOVERY_COLUMNS]);
    expect(calls.in).toEqual(["status", ["verified"]]);
    expect(calls.gt).toEqual(["expires_at", new Date(NOW).toISOString()]);
    // Exceptional first in the query itself, so the 50-row limit can never cut an exceptional deal.
    expect(calls.order).toEqual([["exceptional", { ascending: false }], ["status", { ascending: false }], ["updated_at", { ascending: false }]]);
    expect(deals).toHaveLength(1);
    const allowed = fakeClient({ data: [], error: null });
    await readDiscoveryDeals(allowed.client, NOW, true);
    expect(allowed.calls.in).toEqual(["status", ["cached", "verified"]]);
  });
  it("drops rows the policy rejects even if the database returned them", async () => {
    const { client } = fakeClient({ data: [row({ expires_at: earlier }), row({ id: "2", status: "cached" })], error: null });
    expect(await readDiscoveryDeals(client, NOW, false)).toEqual([]);
  });
  it("throws a generic error on a database error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient({ data: null, error: { code: "42501" } });
    await expect(readDiscoveryDeals(client, NOW, false)).rejects.toThrow("Database request failed");
  });
});

describe("publicReader (anonymous visitors)", () => {
  // publicReader reads the real clock; pin it so the fixture rows (which expire on a fixed date) stay unexpired.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    createClient.mockReset();
  });

  it("uses the publishable key with no session when Supabase is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "pk");
    const fake = fakeClient({ data: [row()], error: null });
    createClient.mockReturnValue(fake.client);
    const { publicReader } = await import("./public");
    const deals = await publicReader().listDiscoveryDeals();
    expect(createClient).toHaveBeenCalledWith("https://x.supabase.co", "pk", { auth: { persistSession: false, autoRefreshToken: false } });
    expect(deals.map((d) => d.id)).toEqual(["1"]);
  });

  it("returns no deals in demo mode (no fixtures shown as deals) and without a database", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    const { publicReader } = await import("./public");
    expect(await publicReader().listDiscoveryDeals()).toEqual([]);
    vi.stubEnv("NODE_ENV", "production");
    expect(await publicReader().listDiscoveryDeals()).toEqual([]);
    expect(createClient).not.toHaveBeenCalled();
  });
});
