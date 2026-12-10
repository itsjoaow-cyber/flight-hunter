import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackgroundPurposeError, providerFetch, resetProviderPauses } from "@/lib/providers/types";
import { UsageLedger, backgroundBudgetFor, backgroundHeadroomPct, backgroundKey, effectiveLimit, resetUsageLedger, usageLedger } from "./ledger";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "fh-bg-"));
  vi.stubEnv("USAGE_DATA_DIR", dir);
  resetUsageLedger();
  resetProviderPauses();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await usageLedger().flush();
  vi.unstubAllEnvs();
  resetUsageLedger();
  await rm(dir, { recursive: true, force: true });
});

const serpUrl = (q: string) => `https://serpapi.com/search.json?engine=google_flights&q=${q}&api_key=SECRET123`;

/** Stand-in for provider_budget_reserve with one counter per provider key, same contract as the SQL. */
function fakeDb(refuse: string[] = []) {
  const calls: { p_provider: string; p_daily_limit: number | null; p_monthly_limit: number | null }[] = [];
  const client = {
    // Usage events are still written (insert); budget checks never read provider_usage.
    from: () => ({ insert: async () => ({ error: null }) }),
    rpc: (_name: string, args: (typeof calls)[number]) => ({
      abortSignal: async () => {
        calls.push(args);
        if (refuse.includes(args.p_provider)) return { data: [{ allowed: false, period: "day", used: 0 }], error: null };
        return { data: [{ allowed: true, period: null, used: 1 }], error: null };
      },
    }),
  };
  return { client: client as never, calls };
}

function useLedger(ledger: UsageLedger) {
  (globalThis as unknown as { __fhUsage?: UsageLedger }).__fhUsage = ledger;
}

describe("background ceilings (limit − reserve − headroom, never negative)", () => {
  it("gives the documented SerpApi Free numbers: 111/month and 6/day", () => {
    expect(effectiveLimit("serpapi", 230, "background")).toBe(111);
    expect(effectiveLimit("serpapi", 20, "background")).toBe(6);
    // Travellers keep the rest; booking checks keep the whole budget.
    expect(effectiveLimit("serpapi", 20, "discovery")).toBe(16);
    expect(effectiveLimit("serpapi", 20, "checkout")).toBe(20);
  });

  it("gives the documented Starter numbers: 471/month and 26/day", () => {
    expect(effectiveLimit("serpapi", 950, "background")).toBe(471);
    expect(effectiveLimit("serpapi", 60, "background")).toBe(26);
  });

  it("keeps the existing quarter cap on the reserve and clamps at 0", () => {
    vi.stubEnv("SERPAPI_CHECKOUT_RESERVE", "10");
    expect(effectiveLimit("serpapi", 8, "discovery")).toBe(6); // reserve capped at floor(8/4) = 2
    expect(effectiveLimit("serpapi", 8, "background")).toBe(2);
    vi.stubEnv("DISCOVERY_PROVIDER_HEADROOM_PCT", "100");
    expect(effectiveLimit("serpapi", 8, "background")).toBe(0);
    expect(effectiveLimit("serpapi", 0, "background")).toBe(0);
    expect(effectiveLimit("serpapi", 1, "background")).toBe(0);
  });

  it("reads the headroom from env, clamped to 0–100, defaulting to 50", () => {
    expect(backgroundHeadroomPct()).toBe(50);
    for (const [v, want] of [["0", 0], ["25", 25], ["150", 100], ["-5", 0], ["abc", 50], ["", 50]] as const) {
      vi.stubEnv("DISCOVERY_PROVIDER_HEADROOM_PCT", v);
      expect(backgroundHeadroomPct()).toBe(want);
    }
  });
});

describe("background budgets (bg_* counters)", () => {
  it("defaults: no live verification, a small Travelpayouts share, nothing for other providers", () => {
    expect(backgroundBudgetFor("serpapi")).toEqual({ daily: 0, monthly: 0 });
    expect(backgroundBudgetFor("travelpayouts")).toEqual({ daily: 48, monthly: 1000 });
    expect(backgroundBudgetFor("duffel")).toEqual({ daily: 0, monthly: 0 });
    expect(backgroundKey("serpapi")).toBe("bg_serpapi");
  });

  it("reads the verify and Travelpayouts limits from env", () => {
    vi.stubEnv("DISCOVERY_VERIFY_DAILY_LIMIT", "2");
    vi.stubEnv("DISCOVERY_VERIFY_MONTHLY_LIMIT", "40");
    vi.stubEnv("DISCOVERY_TP_DAILY_LIMIT", "10");
    expect(backgroundBudgetFor("serpapi")).toEqual({ daily: 2, monthly: 40 });
    expect(backgroundBudgetFor("travelpayouts")).toEqual({ daily: 10, monthly: 1000 });
  });

  it("refuses background work without the shared Supabase counter, before any fetch", async () => {
    vi.stubEnv("DISCOVERY_VERIFY_DAILY_LIMIT", "2");
    vi.stubEnv("DISCOVERY_VERIFY_MONTHLY_LIMIT", "40");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(providerFetch(serpUrl("a"), {}, "SerpApi", { purpose: "background" })).rejects.toMatchObject({
      kind: "rate_limited",
      message: expect.stringContaining("shared Supabase budget"),
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses SerpApi background work while the verify budget is 0 (the default), without a database call", async () => {
    const db = fakeDb();
    useLedger(new UsageLedger({ client: db.client }));
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(providerFetch(serpUrl("a"), {}, "SerpApi", { purpose: "background" })).rejects.toMatchObject({ kind: "rate_limited" });
    expect(db.calls).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("takes the bg_ slot first, then the provider budget at the background ceiling", async () => {
    vi.stubEnv("DISCOVERY_VERIFY_DAILY_LIMIT", "2");
    vi.stubEnv("DISCOVERY_VERIFY_MONTHLY_LIMIT", "40");
    const db = fakeDb();
    useLedger(new UsageLedger({ client: db.client }));
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    await providerFetch(serpUrl("a"), {}, "SerpApi", { purpose: "background" });
    expect(db.calls).toEqual([
      { p_provider: "bg_serpapi", p_daily_limit: 2, p_monthly_limit: 40 },
      { p_provider: "serpapi", p_daily_limit: 6, p_monthly_limit: 111 },
    ]);
  });

  it("does not call the provider budget or the network when the bg_ counter refuses", async () => {
    vi.stubEnv("DISCOVERY_VERIFY_DAILY_LIMIT", "2");
    vi.stubEnv("DISCOVERY_VERIFY_MONTHLY_LIMIT", "40");
    const db = fakeDb(["bg_serpapi"]);
    useLedger(new UsageLedger({ client: db.client }));
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(providerFetch(serpUrl("a"), {}, "SerpApi", { purpose: "background" })).rejects.toMatchObject({
      kind: "rate_limited",
      message: expect.stringContaining("background daily budget of 2"),
    });
    expect(db.calls.map((c) => c.p_provider)).toEqual(["bg_serpapi"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never shares a background request with an identical in-flight one, so both are counted", async () => {
    const db = fakeDb();
    useLedger(new UsageLedger({ client: db.client }));
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    const url = "https://api.travelpayouts.com/aviasales/v3/prices_for_dates?origin=EWR&destination=LIS";
    await Promise.all([providerFetch(url, {}, "Travelpayouts", { purpose: "background" }), providerFetch(url, {}, "Travelpayouts", { purpose: "background" })]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(db.calls.filter((c) => c.p_provider === "bg_travelpayouts")).toHaveLength(2);
  });

  it("stops background work at the provider ceiling in per-instance mode too", async () => {
    vi.stubEnv("SERPAPI_DAILY_BUDGET", "20");
    const ledger = new UsageLedger({});
    for (let i = 0; i < 6; i++) await ledger.reserve("serpapi", new Date(), "background");
    await expect(ledger.reserve("serpapi", new Date(), "background")).rejects.toMatchObject({
      message: "daily budget of 20 requests reached (background searches stop 14 short so travellers keep the rest)",
    });
    await ledger.reserve("serpapi", new Date(), "discovery"); // travellers can still search
  });
});

describe("background requests can never be booking checks", () => {
  const refs = [
    `${serpUrl("a")}&booking_token=t1`,
    `${serpUrl("b")}&departure_token=t2`,
    "https://api.duffel.com/air/offers/off_0000AbC123",
  ];

  for (const url of refs)
    it(`throws before any budget or network step: ${new URL(url).searchParams.has("booking_token") ? "booking_token" : new URL(url).searchParams.has("departure_token") ? "departure_token" : "Duffel offer refresh"}`, async () => {
      const db = fakeDb();
      useLedger(new UsageLedger({ client: db.client }));
      const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
      await expect(providerFetch(url, {}, "SerpApi", { purpose: "background" })).rejects.toBeInstanceOf(BackgroundPurposeError);
      expect(db.calls).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    });

  it("leaves ordinary booking checks unchanged", async () => {
    const db = fakeDb();
    useLedger(new UsageLedger({ client: db.client }));
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    await providerFetch(`${serpUrl("c")}&booking_token=t3`, {}, "SerpApi");
    expect(db.calls).toEqual([{ p_provider: "serpapi", p_daily_limit: 20, p_monthly_limit: 230 }]);
  });
});
