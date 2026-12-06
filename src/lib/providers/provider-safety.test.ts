import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchInput } from "@/lib/types";
import { budgetFor, resetUsageLedger, usageLedger } from "@/lib/usage/ledger";
import { REAL_PROVIDERS, activeProviders, providerStatus, runSearch } from "./index";
import { describeProviderMode, providerFetch, resetProviderPauses } from "./types";

const KEY = "serp-test-key-SECRET";
const serpUrl = (q: string, key = KEY) => `https://serpapi.com/search.json?engine=google_flights&q=${q}&api_key=${key}`;
const warnings = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((c) => c.map(String).join(" "));

let day = 10;
/** A fresh search each time, so runSearch's per-process cache never answers for a previous test. */
const freshInput = (): SearchInput => ({
  origin: "LIS", destinations: ["BCN"], dateMode: "exact", departDate: `2027-03-${++day}`, oneWay: true,
  adults: 1, cabin: "economy", currency: "EUR", directOnly: false,
});

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  for (const k of ["SERPAPI_API_KEY", "DUFFEL_ACCESS_TOKEN", "TRAVELPAYOUTS_TOKEN", "SUPABASE_SERVICE_ROLE_KEY", "PROVIDER_AUTH_PAUSE_MINUTES"]) vi.stubEnv(k, "");
  resetUsageLedger();
  resetProviderPauses();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("default provider budgets", () => {
  it("Duffel and Travelpayouts have finite default daily and monthly budgets", () => {
    for (const p of ["duffel", "travelpayouts"]) {
      const b = budgetFor(p);
      expect(b.daily).toBeGreaterThan(0);
      expect(b.monthly).toBeGreaterThan(b.daily!);
    }
    expect(budgetFor("serpapi")).toEqual({ daily: 20, monthly: 230 });
  });

  it("the defaults stay overridable by <PROVIDER>_DAILY_BUDGET / _MONTHLY_BUDGET", () => {
    vi.stubEnv("DUFFEL_DAILY_BUDGET", "7");
    vi.stubEnv("TRAVELPAYOUTS_MONTHLY_BUDGET", "9");
    expect(budgetFor("duffel").daily).toBe(7);
    expect(budgetFor("travelpayouts").monthly).toBe(9);
  });
});

describe("auth-failure pause", () => {
  it("after a 401, the provider is paused: no network call and no budget reserved", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(providerFetch(serpUrl("a"), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const reserve = vi.spyOn(usageLedger(), "reserve");
    await expect(providerFetch(serpUrl("b"), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    await expect(providerFetch(serpUrl("c"), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(reserve).not.toHaveBeenCalled();
    expect(usageLedger().summary().find((s) => s.provider === "serpapi")?.month).toBe(1);
  });

  it("logs one tagged warning per pause, without the key", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(providerFetch(serpUrl("a"), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    for (const q of ["b", "c", "d"]) await expect(providerFetch(serpUrl(q), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    const paused = warnings(warn).filter((w) => w.includes("pausing"));
    expect(paused).toHaveLength(1);
    expect(paused[0]).toContain("[provider:serpapi]");
    expect(paused[0]).toContain("15 minutes");
    expect(warnings(warn).join("\n")).not.toContain(KEY);
  });

  it("a 403 is logged as auth but does not pause (it can be a permission or resource problem, not the credential)", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 403 }));
    const duffel = { method: "POST", body: "{}", headers: { Authorization: "Bearer duffel_test_x" } };
    await expect(providerFetch("https://api.duffel.com/air/offer_requests", duffel, "Duffel")).rejects.toMatchObject({ kind: "auth" });
    await expect(providerFetch("https://api.duffel.com/air/offer_requests", duffel, "Duffel")).rejects.toMatchObject({ kind: "auth" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(warnings(warn).some((w) => w.includes("[provider:duffel]") && w.includes("auth"))).toBe(true);
    expect(warnings(warn).some((w) => w.includes("pausing"))).toBe(false);
  });

  it("lifts after PROVIDER_AUTH_PAUSE_MINUTES", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
    vi.stubEnv("PROVIDER_AUTH_PAUSE_MINUTES", "2");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(providerFetch(serpUrl("a"), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    vi.setSystemTime(new Date("2027-01-01T00:01:30Z"));
    await expect(providerFetch(serpUrl("b"), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date("2027-01-01T00:02:01Z"));
    fetchMock.mockResolvedValue(Response.json({}));
    await expect(providerFetch(serpUrl("c"), {}, "SerpApi")).resolves.toBeInstanceOf(Response);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // The expired entry was removed when read, so the map does not grow.
    expect((globalThis as unknown as { __fhAuthPause: Map<string, number> }).__fhAuthPause.size).toBe(0);
  });

  it("PROVIDER_AUTH_PAUSE_MINUTES=0 turns the pause off", async () => {
    vi.stubEnv("PROVIDER_AUTH_PAUSE_MINUTES", "0");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(providerFetch(serpUrl("a"), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    await expect(providerFetch(serpUrl("b"), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("a rotated credential is not paused, and header credentials (Duffel, Travelpayouts) are paused too", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(providerFetch(serpUrl("a"), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    fetchMock.mockResolvedValue(Response.json({}));
    await expect(providerFetch(serpUrl("b", "rotated-key"), {}, "SerpApi")).resolves.toBeInstanceOf(Response);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockResolvedValue(new Response("{}", { status: 401 }));
    const duffel = { method: "POST", body: "{}", headers: { Authorization: "Bearer duffel_test_x" } };
    await expect(providerFetch("https://api.duffel.com/air/offer_requests", duffel, "Duffel")).rejects.toMatchObject({ kind: "auth" });
    await expect(providerFetch("https://api.duffel.com/air/offer_requests", duffel, "Duffel")).rejects.toMatchObject({ kind: "auth" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("a pause on one provider never pauses another", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(providerFetch(serpUrl("a"), {}, "SerpApi")).rejects.toMatchObject({ kind: "auth" });
    fetchMock.mockResolvedValue(Response.json({}));
    const tp = { headers: { "X-Access-Token": "tp-test" } };
    await expect(providerFetch("https://api.travelpayouts.com/aviasales/v3/prices_for_dates?origin=LIS", tp, "Travelpayouts")).resolves.toBeInstanceOf(Response);
  });
});

describe("provider error logging", () => {
  it.each([
    [429, "rate_limited"],
    [400, "bad_request"],
    [503, "unavailable"],
    [401, "auth"],
    [403, "auth"],
  ])("HTTP %s logs a tagged %s warning with the provider name and no secrets", async (status, kind) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status }));
    await expect(providerFetch(serpUrl("x"), {}, "SerpApi")).rejects.toMatchObject({ kind });
    const lines = warnings(warn);
    expect(lines.some((l) => l.includes("[provider:serpapi]") && l.includes(kind))).toBe(true);
    expect(lines.join("\n")).not.toContain(KEY);
    expect(lines.join("\n")).not.toContain("api_key");
  });

  it("timeouts and budget refusals are logged too", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(Object.assign(new Error("t"), { name: "TimeoutError" }));
    await expect(providerFetch(serpUrl("t"), {}, "SerpApi")).rejects.toMatchObject({ kind: "timeout" });
    vi.stubEnv("SERPAPI_DAILY_BUDGET", "0");
    await expect(providerFetch(serpUrl("u"), {}, "SerpApi")).rejects.toMatchObject({ kind: "rate_limited" });
    const lines = warnings(warn);
    expect(lines.some((l) => l.includes("[provider:serpapi]") && l.includes("timeout"))).toBe(true);
    expect(lines.some((l) => l.includes("[provider:serpapi]") && l.includes("rate_limited") && l.includes("budget"))).toBe(true);
    expect(lines.join("\n")).not.toContain(KEY);
  });
});

describe("never silently switches to a paid provider", () => {
  it("each provider is active only when its own credential is set", () => {
    const ids = () => activeProviders().providers.map((p) => p.id);
    expect(activeProviders()).toMatchObject({ demo: true });
    expect(ids()).toEqual(["demo"]);
    vi.stubEnv("SERPAPI_API_KEY", KEY);
    expect(ids()).toEqual(["serpapi"]);
    vi.stubEnv("SERPAPI_API_KEY", "");
    vi.stubEnv("DUFFEL_ACCESS_TOKEN", "duffel_test_x");
    expect(ids()).toEqual(["duffel"]);
    vi.stubEnv("DUFFEL_ACCESS_TOKEN", "");
    vi.stubEnv("TRAVELPAYOUTS_TOKEN", "tp-test");
    expect(ids()).toEqual(["travelpayouts"]);
    // Unrelated settings (markers, budgets) never activate a provider.
    vi.stubEnv("TRAVELPAYOUTS_TOKEN", "");
    vi.stubEnv("TRAVELPAYOUTS_MARKER", "123");
    vi.stubEnv("DUFFEL_DAILY_BUDGET", "100");
    expect(ids()).toEqual(["demo"]);
  });

  it("a failing provider never brings in another provider or demo data", async () => {
    vi.stubEnv("SERPAPI_API_KEY", KEY);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 401 }));
    const out = await runSearch(freshInput());
    expect(out.demo).toBe(false);
    expect(out.providers.map((p) => p.id)).toEqual(["serpapi"]);
    expect(out.deals).toEqual([]);
    expect(fetchMock.mock.calls.every(([u]) => new URL(String(u)).hostname === "serpapi.com")).toBe(true);
    // While paused, the next search still runs only SerpApi (and makes no request at all).
    const calls = fetchMock.mock.calls.length;
    const again = await runSearch(freshInput());
    expect(again.providers.map((p) => p.id)).toEqual(["serpapi"]);
    expect(again.demo).toBe(false);
    expect(fetchMock.mock.calls.length).toBe(calls);
  });

  it("an exhausted budget never brings in another provider or demo data", async () => {
    vi.stubEnv("SERPAPI_API_KEY", KEY);
    vi.stubEnv("SERPAPI_DAILY_BUDGET", "0");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));
    const out = await runSearch(freshInput());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(out.demo).toBe(false);
    expect(out.providers.map((p) => p.id)).toEqual(["serpapi"]);
    expect(out.coverage.map((c) => [c.id, c.status])).toEqual([["serpapi", "failed"]]);
  });
});

describe("startup provider mode log", () => {
  it("names live and unconfigured providers without values", () => {
    vi.stubEnv("SERPAPI_API_KEY", KEY);
    const line = describeProviderMode(providerStatus());
    expect(line).toContain("live: serpapi");
    expect(line).toContain("not configured: duffel, travelpayouts");
    expect(line).not.toContain(KEY);
  });

  it("says plainly when searches use demo sample fares", () => {
    expect(describeProviderMode(providerStatus())).toMatch(/no flight provider is configured.*demo sample fares/i);
    expect(REAL_PROVIDERS.map((p) => p.id)).toEqual(["serpapi", "duffel", "travelpayouts"]);
  });

  it("register() logs the mode once at startup", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("TRAVELPAYOUTS_TOKEN", "tp-secret-value");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const { register } = await import("@/instrumentation");
    await register();
    const logged = info.mock.calls.map((c) => c.map(String).join(" ")).join("\n");
    expect(logged).toContain("[startup]");
    expect(logged).toContain("live: travelpayouts");
    expect(logged).not.toContain("tp-secret-value");
  });
});
