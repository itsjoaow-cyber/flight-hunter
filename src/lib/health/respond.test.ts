import { afterEach, describe, expect, it, vi } from "vitest";
import { createHealthHandler, DETAIL_CACHE_MS, headStatus, type HealthDeps } from "./respond";

const TOKEN = "health-token-0123456789abcdefghijkl"; // 35 characters
// Fake secrets that must never appear in any response body.
const SECRETS = {
  APP_SECRET: "app-secret-SHOULD-NOT-LEAK-0123456789abcdef",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-SHOULD-NOT-LEAK-eyJhbGciOi",
  NEXT_PUBLIC_SUPABASE_URL: "https://leakyproject.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_SHOULD-NOT-LEAK",
  NEXT_PUBLIC_SITE_URL: "https://nip-hunter.example",
  SERPAPI_API_KEY: "serp-key-SHOULD-NOT-LEAK",
  DUFFEL_ACCESS_TOKEN: "duffel_test_SHOULD-NOT-LEAK",
  TRAVELPAYOUTS_TOKEN: "tp-token-SHOULD-NOT-LEAK",
  ADMIN_EMAILS: "owner@private-mail.example",
};
const PROD = { NODE_ENV: "production", ...SECRETS };

function setup(env: Record<string, string | undefined>, over: Partial<HealthDeps> = {}) {
  const load = vi.fn(async () => {});
  const summary = vi.fn(() => [{ provider: "serpapi", today: 5, month: 46 }]);
  let now = Date.parse("2026-12-06T12:00:00Z");
  const deps: HealthDeps = {
    env,
    configuredProviders: () => 2,
    providerIds: ["serpapi", "duffel", "travelpayouts"],
    ledger: () => ({ load, summary }),
    budgetFor: (p) => (p === "serpapi" ? { daily: 20, monthly: 230 } : p === "duffel" ? { daily: 0 } : {}),
    now: () => now,
    ...over,
  };
  return { handle: createHealthHandler(deps), load, advance: (ms: number) => (now += ms) };
}

const get = (auth?: string) => new Request("http://localhost/api/health", auth === undefined ? undefined : { headers: { authorization: auth } });

async function read(res: Response) {
  const text = await res.text();
  return { status: res.status, cache: res.headers.get("cache-control"), text, body: JSON.parse(text) as Record<string, unknown> };
}

afterEach(() => vi.unstubAllEnvs());

describe("public /api/health", () => {
  it("returns only { status } with no-store, and never reads the ledger", async () => {
    const { handle, load } = setup({ ...PROD, HEALTH_TOKEN: TOKEN });
    const r = await read(await handle(get()));
    expect(r.body).toEqual({ status: "ok" });
    expect(Object.keys(r.body)).toEqual(["status"]);
    expect([r.status, r.cache]).toEqual([200, "no-store"]);
    expect(load).not.toHaveBeenCalled();
  });

  it("gives the public body for a missing, wrong or short token", async () => {
    const { handle, load } = setup({ ...PROD, HEALTH_TOKEN: TOKEN });
    for (const auth of ["", "Bearer", `Bearer ${TOKEN.slice(0, 31)}`, `Bearer ${TOKEN}0`, `Basic ${TOKEN}`, TOKEN]) {
      expect((await read(await handle(get(auth)))).body, auth).toEqual({ status: "ok" });
    }
    expect(load).not.toHaveBeenCalled();
  });

  it("disables detail when HEALTH_TOKEN is unset or shorter than 32 characters", async () => {
    expect((await read(await setup(PROD).handle(get(`Bearer ${TOKEN}`)))).body).toEqual({ status: "ok" });
    const short = "z".repeat(20);
    expect((await read(await setup({ ...PROD, HEALTH_TOKEN: short }).handle(get(`Bearer ${short}`)))).body).toEqual({ status: "ok" });
  });

  it("reports degraded as 200 and unavailable as 503, still status only", async () => {
    const degraded = await read(await setup({ NODE_ENV: "production", APP_SECRET: SECRETS.APP_SECRET }).handle(get()));
    expect([degraded.status, degraded.body]).toEqual([200, { status: "degraded" }]);
    const down = await read(await setup({ ...PROD, APP_SECRET: "short" }).handle(get()));
    expect([down.status, down.body]).toEqual([503, { status: "unavailable" }]);
  });

  it("HEAD returns the public status code with no body", async () => {
    const ok = headStatus({ env: PROD, configuredProviders: () => 1 });
    expect([ok.status, ok.headers.get("cache-control"), await ok.text()]).toEqual([200, "no-store", ""]);
    expect(headStatus({ env: { ...PROD, APP_SECRET: undefined }, configuredProviders: () => 1 }).status).toBe(503);
  });
});

describe("detailed /api/health", () => {
  it("adds fixed-string checks and budget percentages for the correct token", async () => {
    const { handle, load } = setup({ ...PROD, HEALTH_TOKEN: TOKEN });
    const r = await read(await handle(get(`Bearer ${TOKEN}`)));
    expect([r.status, r.cache]).toEqual([200, "no-store"]);
    expect(r.body.status).toBe("ok");
    expect((r.body.checks as { name: string }[]).map((c) => c.name)).toEqual(["app_secret", "site_url", "auth", "shared_store", "providers", "usage_ledger"]);
    expect(r.body.budgets).toEqual([
      { provider: "serpapi", daily: 25, monthly: 20 },
      { provider: "duffel", daily: 100, monthly: "unlimited" },
      { provider: "travelpayouts", daily: "unlimited", monthly: "unlimited" },
    ]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("maps a failing or slow ledger to a fixed 'unavailable' without leaking the error", async () => {
    const failing = setup({ ...PROD, HEALTH_TOKEN: TOKEN }, {
      ledger: () => ({ load: async () => Promise.reject(new Error("provider_usage read failed: leakyproject.supabase.co")), summary: () => [] }),
    });
    const r = await read(await failing.handle(get(`Bearer ${TOKEN}`)));
    expect([r.status, r.body.status]).toEqual([200, "degraded"]);
    expect(r.body.checks).toContainEqual({ name: "usage_ledger", level: "warn", detail: "unavailable" });
    expect(r.body.budgets).toContainEqual({ provider: "serpapi", daily: "unavailable", monthly: "unavailable" });
    expect(r.text).not.toContain("leakyproject");

    const slow = setup({ ...PROD, HEALTH_TOKEN: TOKEN }, { ledgerTimeoutMs: 10, ledger: () => ({ load: () => new Promise<void>(() => {}), summary: () => [] }) });
    expect((await read(await slow.handle(get(`Bearer ${TOKEN}`)))).body.checks).toContainEqual({ name: "usage_ledger", level: "warn", detail: "unavailable" });

    const throwing = setup({ ...PROD, HEALTH_TOKEN: TOKEN }, { ledger: () => { throw new Error("boom"); } });
    expect((await read(await throwing.handle(get(`Bearer ${TOKEN}`)))).body.checks).toContainEqual({ name: "usage_ledger", level: "warn", detail: "unavailable" });
  });

  it("returns 503 when configuration makes the instance unavailable", async () => {
    const r = await read(await setup({ ...PROD, APP_SECRET: "short", HEALTH_TOKEN: TOKEN }).handle(get(`Bearer ${TOKEN}`)));
    expect([r.status, r.body.status]).toEqual([503, "unavailable"]);
  });

  it("reuses the detailed result for 30 seconds", async () => {
    const { handle, load, advance } = setup({ ...PROD, HEALTH_TOKEN: TOKEN });
    await handle(get(`Bearer ${TOKEN}`));
    advance(DETAIL_CACHE_MS - 1);
    await handle(get(`Bearer ${TOKEN}`));
    expect(load).toHaveBeenCalledTimes(1);
    advance(1);
    await handle(get(`Bearer ${TOKEN}`));
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("detail cache failure", () => {
  it("drops a rejected detailed computation instead of failing for 30 seconds", async () => {
    let calls = 0;
    const { handle } = setup({ ...PROD, HEALTH_TOKEN: TOKEN }, {
      budgetFor: () => {
        if (calls++ === 0) throw new Error("boom");
        return {};
      },
    });
    await expect(handle(get(`Bearer ${TOKEN}`))).rejects.toThrow("boom");
    const r = await read(await handle(get(`Bearer ${TOKEN}`))); // same clock: still inside the 30 s window
    expect([r.status, r.body.status]).toEqual([200, "ok"]);
  });
});

describe("public path cost", () => {
  it("never touches the ledger or budgets for public requests", async () => {
    const ledger = vi.fn(() => ({ load: async () => {}, summary: () => [] }));
    const budgetFor = vi.fn(() => ({}));
    const { handle } = setup({ ...PROD, HEALTH_TOKEN: TOKEN }, { ledger, budgetFor });
    for (const auth of [undefined, "Bearer wrong", `Bearer ${TOKEN.slice(1)}`]) await handle(get(auth));
    headStatus({ env: PROD, configuredProviders: () => 1 });
    expect(ledger).not.toHaveBeenCalled();
    expect(budgetFor).not.toHaveBeenCalled();
  });
});

describe("no secrets in any body", () => {
  it("never echoes env values, keys, URLs, hostnames, emails or the token", async () => {
    const env = { ...PROD, HEALTH_TOKEN: TOKEN };
    const bodies: string[] = [];
    for (const e of [env, { ...env, APP_SECRET: "short" }, { ...env, NEXT_PUBLIC_SITE_URL: "http://nip-hunter.example" }]) {
      const { handle } = setup(e);
      bodies.push((await read(await handle(get()))).text, (await read(await handle(get(`Bearer ${TOKEN}`)))).text);
    }
    const forbidden = [...Object.values(SECRETS), TOKEN, "leakyproject", "nip-hunter.example", "private-mail", "@"];
    for (const body of bodies) for (const v of forbidden) expect(body, v).not.toContain(v);
  });
});

describe("route module", () => {
  it("serves the minimal public body from process.env", async () => {
    vi.stubEnv("HEALTH_TOKEN", TOKEN);
    const { GET } = await import("@/app/api/health/route");
    const r = await read(await GET(get()));
    expect(Object.keys(r.body)).toEqual(["status"]);
    expect(r.cache).toBe("no-store");
  });

  it("HEAD export returns the public status code with no body", async () => {
    const { HEAD } = await import("@/app/api/health/route");
    const res = HEAD();
    expect([res.status, res.headers.get("cache-control"), await res.text()]).toEqual([200, "no-store", ""]);
  });
});
