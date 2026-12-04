import { describe, expect, it, vi } from "vitest";
import { rateLimitLocal as rateLimit } from "@/lib/rate-limit";
import { signToken, verifyToken } from "./sign";

describe("signed tokens", () => {
  it("round-trips and rejects tampering or purpose swaps", () => {
    const t = signToken("deal", '{"priceTotal":100}');
    expect(verifyToken("deal", t)).toBe('{"priceTotal":100}');
    const forged = Buffer.from('{"priceTotal":1}').toString("base64url") + t.slice(t.indexOf("."));
    expect(verifyToken("deal", forged)).toBeNull();
    expect(verifyToken("demo-session", t)).toBeNull();
    expect(verifyToken("deal", "garbage")).toBeNull();
    expect(verifyToken("deal", undefined)).toBeNull();
  });
});

describe("rateLimit", () => {
  it("blocks after the limit and resets after the window", () => {
    const k = `t-${Math.random()}`;
    for (let i = 0; i < 3; i++) expect(rateLimit(k, 3, 1000, 0).ok).toBe(true);
    expect(rateLimit(k, 3, 1000, 10)).toMatchObject({ ok: false, retryAfterS: 1 });
    expect(rateLimit(k, 3, 1000, 1001).ok).toBe(true);
  });
});

describe("signing secret", () => {
  it("requires a stable 32+ character secret in production unless the private demo server is active", async () => {
    const { secret } = await import("./sign");
    const good = "x".repeat(32);
    expect(secret({ NODE_ENV: "production", APP_SECRET: good }, false)).toBe(good);
    expect(() => secret({ NODE_ENV: "production" }, false)).toThrow(/APP_SECRET must be set/);
    expect(() => secret({ NODE_ENV: "production", APP_SECRET: "short" }, false)).toThrow(/at least 32/);
    expect(() => secret({ NODE_ENV: "production", APP_SECRET: "short" }, true)).toThrow(/at least 32/); // a set secret is always checked
    expect(secret({ NODE_ENV: "production" }, true)).toMatch(/^[0-9a-f]{64}$/);
    expect(secret({ NODE_ENV: "development" }, false)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("does not relax the rule when ALLOW_DEMO_AUTH is left on next to a real Supabase setup", async () => {
    const { secretProblem } = await import("./sign");
    const { isDemoAuth } = await import("@/lib/env");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_DEMO_AUTH", "1");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "k");
    vi.stubEnv("APP_SECRET", "");
    expect(isDemoAuth()).toBe(false);
    expect(secretProblem()).toMatch(/must be set/);
    vi.unstubAllEnvs();
  });
});
