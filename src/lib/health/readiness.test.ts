import { describe, expect, it } from "vitest";
import { configChecks, httpStatus, overall } from "./readiness";

// Cases adapted from draft PR #91 (issue #90).
const SECRET = "x".repeat(32);
const SUPA = { NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk" };
const level = (env: Record<string, string>, providers: number, name: string) => configChecks(env, providers).find((c) => c.name === name)?.level;
const status = (env: Record<string, string>, providers: number) => overall(configChecks(env, providers));

describe("configChecks", () => {
  it("is ok in development with nothing configured", () => {
    expect(status({ NODE_ENV: "development" }, 0)).toBe("ok");
    expect(configChecks({ NODE_ENV: "development" }, 0).map((c) => c.name)).toEqual(["app_secret", "site_url", "auth", "shared_store", "providers"]);
  });

  it("is ok for a fully configured production deploy", () => {
    const checks = configChecks({ NODE_ENV: "production", APP_SECRET: SECRET, NEXT_PUBLIC_SITE_URL: "https://nip.example", SUPABASE_SERVICE_ROLE_KEY: "srk", ...SUPA }, 2);
    expect(checks.every((c) => c.level === "ok")).toBe(true);
    expect(checks).toContainEqual({ name: "providers", level: "ok", detail: "2 configured" });
  });

  it("fails without a usable production secret", () => {
    expect(level({ NODE_ENV: "production", ...SUPA }, 1, "app_secret")).toBe("fail");
    expect(level({ NODE_ENV: "production", APP_SECRET: "short", ...SUPA }, 1, "app_secret")).toBe("fail");
    expect(status({ NODE_ENV: "production", ...SUPA }, 1)).toBe("unavailable");
  });

  it("lets an opted-in private demo server run with a per-process secret, as a warning", () => {
    const env = { NODE_ENV: "production", ALLOW_DEMO_AUTH: "1" };
    expect([level(env, 0, "app_secret"), level(env, 0, "auth"), status(env, 0)]).toEqual(["ok", "warn", "degraded"]);
  });

  it("requires the site URL for sign-in links when Supabase runs in production", () => {
    const base = { NODE_ENV: "production", APP_SECRET: SECRET, SUPABASE_SERVICE_ROLE_KEY: "srk", ...SUPA };
    expect(level(base, 1, "site_url")).toBe("fail");
    expect(level({ ...base, NEXT_PUBLIC_SITE_URL: "http://nip.example" }, 1, "site_url")).toBe("warn");
    expect(level({ ...base, NEXT_PUBLIC_SITE_URL: "https://nip.example" }, 1, "site_url")).toBe("ok");
  });

  it("warns in production when sign-in is unavailable, the store is per instance, or no provider is configured", () => {
    const env = { NODE_ENV: "production", APP_SECRET: SECRET };
    expect([level(env, 0, "auth"), level(env, 0, "shared_store"), level(env, 0, "providers"), status(env, 0)]).toEqual(["warn", "warn", "warn", "degraded"]);
  });

  it("maps unavailable to 503 and everything else to 200", () => {
    expect([httpStatus("ok"), httpStatus("degraded"), httpStatus("unavailable")]).toEqual([200, 200, 503]);
  });
});
