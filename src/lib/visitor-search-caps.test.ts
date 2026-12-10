import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ session: null as null | { user: { id: string } }, xff: "198.51.100.1" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": m.xff }) }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => m.session }));
const createClient = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({ createClient }));

const { limitSearch } = await import("./visitor");

const g = globalThis as unknown as { __fhRate?: Map<string, unknown>; __fhRateDb?: unknown };
let n = 0;
const nextIp = () => (m.xff = `198.51.100.${++n % 250}`);

async function run(times: number) {
  const out = [];
  for (let i = 0; i < times; i++) out.push(await limitSearch());
  return out;
}

describe("limitSearch", () => {
  beforeEach(() => {
    g.__fhRate?.clear();
    g.__fhRateDb = null;
    m.session = null;
    nextIp();
    for (const k of ["SERPAPI_API_KEY", "DUFFEL_ACCESS_TOKEN", "TRAVELPAYOUTS_TOKEN", "DUFFEL_DAILY_BUDGET", "TRAVELPAYOUTS_DAILY_BUDGET", "SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_URL", "SEARCH_VISITOR_DAILY_LIMIT", "SEARCH_SITE_HOURLY_LIMIT"])
      vi.stubEnv(k, "");
    // No test may reach a provider or any network.
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("network disabled in tests"))));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps the 20/minute burst limit and its wording", async () => {
    const r = await run(21);
    expect(r.slice(0, 20).every((x) => x.ok)).toBe(true);
    expect(r[20].ok).toBe(false);
    expect(r[20].message).toMatch(/^You're searching very quickly\. Please wait \d+s and try again\.$/);
  });

  it("demo/sample searches are exempt from the daily and hourly caps", async () => {
    vi.stubEnv("SEARCH_VISITOR_DAILY_LIMIT", "2");
    vi.stubEnv("SEARCH_SITE_HOURLY_LIMIT", "2");
    const r = await run(6);
    expect(r.every((x) => x.ok)).toBe(true);
  });

  it("Duffel-only or Travelpayouts-only deployments are not capped, even with budgets (caps are SerpApi-sized)", async () => {
    vi.stubEnv("SEARCH_VISITOR_DAILY_LIMIT", "2");
    vi.stubEnv("SEARCH_SITE_HOURLY_LIMIT", "2");
    vi.stubEnv("DUFFEL_ACCESS_TOKEN", "duffel_test_not_real");
    vi.stubEnv("DUFFEL_DAILY_BUDGET", "100");
    vi.stubEnv("TRAVELPAYOUTS_TOKEN", "tp-test-not-real");
    vi.stubEnv("TRAVELPAYOUTS_DAILY_BUDGET", "100");
    expect((await run(6)).every((x) => x.ok)).toBe(true);
  });

  it("caps each visitor per day when SerpApi is configured", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key-not-real");
    vi.stubEnv("SEARCH_VISITOR_DAILY_LIMIT", "3");
    vi.stubEnv("SEARCH_SITE_HOURLY_LIMIT", "100");
    const r = await run(4);
    expect(r.slice(0, 3).every((x) => x.ok)).toBe(true);
    expect(r[3].ok).toBe(false);
    expect(r[3].message).toMatch(/limit of live searches for the last 24 hours/);
    expect(r[3].retryAfterS).toBeGreaterThan(23 * 3600);
    // Another visitor is unaffected.
    nextIp();
    expect((await limitSearch()).ok).toBe(true);
  });

  it("the daily cap follows a signed-in user across addresses", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key-not-real");
    vi.stubEnv("SEARCH_VISITOR_DAILY_LIMIT", "2");
    m.session = { user: { id: "user-1" } };
    await run(2);
    nextIp();
    expect((await limitSearch()).ok).toBe(false);
  });

  it("caps live searches site-wide per hour, across visitors", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key-not-real");
    vi.stubEnv("SEARCH_VISITOR_DAILY_LIMIT", "100");
    vi.stubEnv("SEARCH_SITE_HOURLY_LIMIT", "3");
    for (let i = 0; i < 3; i++) {
      nextIp();
      expect((await limitSearch()).ok).toBe(true);
    }
    nextIp();
    const r = await limitSearch();
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/busy/);
  });

  it("uses sane defaults when the env vars are unset (6 per visitor per day, 12 site-wide per hour)", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key-not-real");
    const r = await run(7);
    expect(r.slice(0, 6).every((x) => x.ok)).toBe(true);
    expect(r[6].ok).toBe(false);
    g.__fhRate?.clear();
    const site = [];
    for (let i = 0; i < 13; i++) {
      nextIp();
      site.push((await limitSearch()).ok);
    }
    expect(site.slice(0, 12).every(Boolean)).toBe(true);
    expect(site[12]).toBe(false);
  });

  it("0 turns a cap off", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key-not-real");
    vi.stubEnv("SEARCH_VISITOR_DAILY_LIMIT", "0");
    vi.stubEnv("SEARCH_SITE_HOURLY_LIMIT", "0");
    expect((await run(15)).every((x) => x.ok)).toBe(true);
  });

  it("the site-wide cap fails closed when the shared store is configured but down", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("SERPAPI_API_KEY", "test-key-not-real");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    createClient.mockReturnValue({ rpc: () => ({ abortSignal: () => Promise.reject(new Error("db down")) }) });
    const r = await limitSearch();
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/busy/);
  });
});
