import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { providerFetch, purposeOf } from "@/lib/providers/types";
import { UsageLedger, redactForLog, resetUsageLedger, stripCredentials, usageLedger } from "./ledger";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "fh-usage-"));
  vi.stubEnv("USAGE_DATA_DIR", dir);
  resetUsageLedger();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await usageLedger().flush();
  vi.unstubAllEnvs();
  resetUsageLedger();
  await rm(dir, { recursive: true, force: true });
});

const serpUrl = (q: string) => `https://serpapi.com/search.json?engine=google_flights&q=${q}&api_key=SECRET123`;

describe("stripCredentials", () => {
  it("removes api keys and tokens but keeps search params", () => {
    const out = stripCredentials("https://serpapi.com/search.json?engine=google_flights&api_key=SECRET&booking_token=abc&token=t");
    expect(out).not.toContain("SECRET");
    expect(out).not.toContain("token=t");
    expect(out).toContain("engine=google_flights");
    expect(out).toContain("booking_token=abc"); // still distinguishes requests for deduplication
  });

  it("redacts supplier references for logs and the admin view", () => {
    const out = redactForLog("https://serpapi.com/search.json?engine=google_flights&api_key=SECRET&booking_token=abc&departure_token=def&departure_id=JFK");
    expect(out).not.toContain("SECRET");
    expect(out).not.toContain("abc");
    expect(out).not.toContain("def");
    expect(out).toContain("departure_id=JFK");
    expect(redactForLog("not a url")).toBe("");
    expect(redactForLog("https://api.duffel.com/air/offers/off_0000AbC123?return_available_services=false")).toBe("https://api.duffel.com/air/offers/off_[redacted]?return_available_services=false");
  });
});

describe("usage budgets", () => {
  it("refuses requests once the daily budget is used, without calling the provider", async () => {
    vi.stubEnv("SERPAPI_DAILY_BUDGET", "2");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    await providerFetch(serpUrl("a"), {}, "SerpApi");
    await providerFetch(serpUrl("b"), {}, "SerpApi");
    await expect(providerFetch(serpUrl("c"), {}, "SerpApi")).rejects.toMatchObject({ kind: "rate_limited", message: expect.stringContaining("budget") });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(usageLedger().summary()[0]).toMatchObject({ provider: "serpapi", today: 2, month: 2, blocked: 1 });
  });

  it("counts concurrent in-flight requests against the budget", async () => {
    vi.stubEnv("SERPAPI_MONTHLY_BUDGET", "1");
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    const results = await Promise.allSettled([providerFetch(serpUrl("a"), {}, "SerpApi"), providerFetch(serpUrl("b"), {}, "SerpApi")]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("keeps the last requests of the day for booking checks", async () => {
    vi.stubEnv("SERPAPI_DAILY_BUDGET", "8"); // reserve = min(4, 8/4) = 2
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    for (const q of ["a", "b", "c", "d", "e", "f"]) await providerFetch(serpUrl(q), {}, "SerpApi");
    await expect(providerFetch(serpUrl("g"), {}, "SerpApi")).rejects.toMatchObject({ message: expect.stringContaining("kept for booking checks") });
    // A booking check (booking_token) may still use the reserve, up to the full budget.
    await providerFetch(`${serpUrl("h")}&booking_token=t1`, {}, "SerpApi");
    await providerFetch(`${serpUrl("i")}&departure_token=t2`, {}, "SerpApi");
    await expect(providerFetch(`${serpUrl("j")}&booking_token=t3`, {}, "SerpApi")).rejects.toMatchObject({ kind: "rate_limited" });
  });

  it("classifies booking checks", () => {
    expect(purposeOf(new URL("https://serpapi.com/search.json?engine=google_flights&booking_token=x"))).toBe("checkout");
    expect(purposeOf(new URL("https://api.duffel.com/air/offers/off_123"))).toBe("checkout");
    expect(purposeOf(new URL("https://api.duffel.com/air/offer_requests"))).toBe("discovery");
    expect(purposeOf(new URL("https://serpapi.com/search.json?engine=google_travel_explore"))).toBe("discovery");
    expect(purposeOf(new URL("https://serpapi.com/search.json?engine=google_flights&departure_token=x"))).toBe("checkout");
    expect(purposeOf(new URL("https://serpapi.com/search.json?engine=google_flights&departure_id=JFK&arrival_id=LHR"))).toBe("discovery");
  });

  it("never holds back more than a quarter of a small budget", async () => {
    vi.stubEnv("SERPAPI_DAILY_BUDGET", "3"); // floor(3/4) = 0 held back
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    for (const q of ["a", "b", "c"]) await providerFetch(serpUrl(q), {}, "SerpApi");
    await expect(providerFetch(serpUrl("d"), {}, "SerpApi")).rejects.toMatchObject({ kind: "rate_limited" });
  });

  it("applies the reserve to the monthly budget too", async () => {
    vi.stubEnv("SERPAPI_MONTHLY_BUDGET", "8");
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    for (const q of ["a", "b", "c", "d", "e", "f"]) await providerFetch(serpUrl(q), {}, "SerpApi");
    await expect(providerFetch(serpUrl("g"), {}, "SerpApi")).rejects.toMatchObject({ message: expect.stringContaining("monthly") });
    await providerFetch(`${serpUrl("h")}&booking_token=t`, {}, "SerpApi");
  });

  it("leaves providers without a budget unlimited and counts errors", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 500 }));
    for (let i = 0; i < 3; i++) await expect(providerFetch(`https://api.duffel.com/air/offers/${i}`, {}, "Duffel")).rejects.toMatchObject({ kind: "unavailable" });
    expect(usageLedger().summary()[0]).toMatchObject({ provider: "duffel", month: 3, errors: { unavailable: 3 } });
  });
});

describe("in-flight dedupe", () => {
  it("shares one fetch between identical concurrent GETs and gives each caller a readable body", async () => {
    let resolve!: (r: Response) => void;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise<Response>((r) => (resolve = r)));
    const a = providerFetch(serpUrl("same"), {}, "SerpApi");
    const b = providerFetch(serpUrl("same"), {}, "SerpApi");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    resolve(Response.json({ ok: 1 }));
    expect(await (await a).json()).toEqual({ ok: 1 });
    expect(await (await b).json()).toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(usageLedger().summary()[0]).toMatchObject({ month: 1, deduped: 1 });
    // After it settles, the same request goes out again.
    fetchMock.mockImplementation(async () => Response.json({}));
    await providerFetch(serpUrl("same"), {}, "SerpApi");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never shares requests with a body", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    await Promise.all([1, 2].map(() => providerFetch("https://api.duffel.com/air/offer_requests", { method: "POST", body: "{}" }, "Duffel")));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("ledger persistence", () => {
  it("survives a restart via the JSON lines file, without secrets", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    await providerFetch(serpUrl("persist"), {}, "SerpApi");
    await usageLedger().record({ at: new Date().toISOString(), provider: "serpapi", kind: "serpapi:google_flights", outcome: "timeout", deduped: false, url: "" });
    const text = await readFile(path.join(dir, "provider-usage.jsonl"), "utf8");
    expect(text).not.toContain("SECRET123");

    const restarted = new UsageLedger({ dir });
    await restarted.load();
    expect(restarted.summary()[0]).toMatchObject({ provider: "serpapi", today: 2, errors: { timeout: 1 }, kinds: { "serpapi:google_flights": 2 } });
    expect(restarted.recent(1)[0].outcome).toBe("timeout");
  });

  it("skips a torn last line", async () => {
    const l = new UsageLedger({ dir });
    await l.record({ at: new Date().toISOString(), provider: "x", kind: "x:/", outcome: "ok", deduped: false, url: "" });
    const { appendFile } = await import("node:fs/promises");
    await appendFile(path.join(dir, "provider-usage.jsonl"), '{"at":"20');
    const again = new UsageLedger({ dir });
    await again.load();
    expect(again.summary()[0].month).toBe(1);
  });
});
