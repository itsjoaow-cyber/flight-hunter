import { describe, expect, it } from "vitest";
import { readiness } from "./health";

const SECRET = "x".repeat(32);
const SUPA = { NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk" };
const level = (h: ReturnType<typeof readiness>, name: string) => h.checks.find((c) => c.name === name)?.level;

describe("readiness", () => {
  it("is ok in development with nothing configured", () => {
    const h = readiness({ NODE_ENV: "development" }, 0);
    expect(h.status).toBe("ok");
    expect(h.checks.map((c) => c.name)).toEqual(["app_secret", "site_url", "auth", "shared_budget", "providers"]);
  });

  it("is ok for a fully configured production deploy", () => {
    const h = readiness({ NODE_ENV: "production", APP_SECRET: SECRET, NEXT_PUBLIC_SITE_URL: "https://nip.example", SUPABASE_SERVICE_ROLE_KEY: "srk", ...SUPA }, 2);
    expect(h).toEqual({ status: "ok", checks: expect.arrayContaining([{ name: "providers", level: "ok", detail: "2 configured" }]) });
    expect(h.checks.every((c) => c.level === "ok")).toBe(true);
  });

  it("fails without a usable production secret", () => {
    expect(level(readiness({ NODE_ENV: "production", ...SUPA }, 1), "app_secret")).toBe("fail");
    expect(level(readiness({ NODE_ENV: "production", APP_SECRET: "short", ...SUPA }, 1), "app_secret")).toBe("fail");
    expect(readiness({ NODE_ENV: "production", ...SUPA }, 1).status).toBe("unavailable");
  });

  it("lets an opted-in private demo server run with a per-process secret, as a warning", () => {
    const h = readiness({ NODE_ENV: "production", ALLOW_DEMO_AUTH: "1" }, 0);
    expect([level(h, "app_secret"), level(h, "auth"), h.status]).toEqual(["ok", "warn", "degraded"]);
  });

  it("requires the site URL for sign-in links when Supabase runs in production", () => {
    const base = { NODE_ENV: "production", APP_SECRET: SECRET, SUPABASE_SERVICE_ROLE_KEY: "srk", ...SUPA };
    expect(level(readiness(base, 1), "site_url")).toBe("fail");
    expect(level(readiness({ ...base, NEXT_PUBLIC_SITE_URL: "http://nip.example" }, 1), "site_url")).toBe("warn");
    expect(level(readiness({ ...base, NEXT_PUBLIC_SITE_URL: "https://nip.example" }, 1), "site_url")).toBe("ok");
  });

  it("warns in production when sign-in is unavailable, budgets are per instance, or no provider is configured", () => {
    const h = readiness({ NODE_ENV: "production", APP_SECRET: SECRET }, 0);
    expect([level(h, "auth"), level(h, "shared_budget"), level(h, "providers"), h.status]).toEqual(["warn", "warn", "warn", "degraded"]);
  });

  it("never echoes configuration values", () => {
    const env = { NODE_ENV: "production", APP_SECRET: SECRET, NEXT_PUBLIC_SITE_URL: "http://nip.example", SUPABASE_SERVICE_ROLE_KEY: "srk-value", ...SUPA };
    const body = JSON.stringify(readiness(env, 1));
    for (const v of [SECRET, "nip.example", "srk-value", "proj.supabase.co", "pk\""]) expect(body).not.toContain(v);
  });
});
