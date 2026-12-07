import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { rateLimit, rateLimitLocal, sharedKey } from "./rate-limit";

const createClient = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({ createClient }));

type Reply = { data: unknown; error: { message: string } | null } | Error;

/** Minimal stand-in for supabase.rpc(...).abortSignal(...), recording each call. */
function fakeClient(replies: Reply[]) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const client = {
    rpc(fn: string, args: Record<string, unknown>) {
      calls.push({ fn, args });
      const r = replies.shift() ?? { data: null, error: { message: "no reply" } };
      return { abortSignal: () => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r)) };
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const SECRET = "s".repeat(32);
const g = globalThis as unknown as { __fhRateWarned?: boolean; __fhRateDb?: unknown };
beforeEach(() => {
  // Module state survives between tests; reset it so results don't depend on test order.
  g.__fhRateWarned = false;
  g.__fhRateDb = null;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  createClient.mockReset();
});

describe("rateLimitLocal", () => {
  it("blocks after the limit and resets after the window", () => {
    const k = `t-${Math.random()}`;
    for (let i = 0; i < 2; i++) expect(rateLimitLocal(k, 2, 1000, 0).ok).toBe(true);
    expect(rateLimitLocal(k, 2, 1000, 400)).toEqual({ ok: false, retryAfterS: 1 });
    expect(rateLimitLocal(k, 2, 1000, 1000).ok).toBe(true);
  });
});

describe("sharedKey", () => {
  it("keeps the limiter name but stores no address or user id", () => {
    const k = sharedKey("search:ip:203.0.113.9", SECRET);
    expect(k.startsWith("search:")).toBe(true);
    expect(k).not.toContain("203.0.113.9");
    expect(k.length).toBeLessThanOrEqual(120);
    expect(sharedKey("search:ip:203.0.113.9", SECRET)).toBe(k);
    expect(sharedKey("search:ip:203.0.113.10", SECRET)).not.toBe(k);
    expect(sharedKey("search:ip:203.0.113.9", "t".repeat(32))).not.toBe(k);
  });
});

describe("rateLimit (shared store)", () => {
  it("uses the database count and reset time when the shared store answers", async () => {
    // Fixed secret: the stored key is then exactly predictable instead of depending on a random per-process secret.
    vi.stubEnv("APP_SECRET", SECRET);
    const { client, calls } = fakeClient([
      { data: [{ hits: 3, retry_after_ms: 40_000 }], error: null },
      { data: [{ hits: 4, retry_after_ms: 39_001 }], error: null },
    ]);
    expect(await rateLimit("alert:u1", 3, 60_000, { client })).toEqual({ ok: true, retryAfterS: 0 });
    expect(await rateLimit("alert:u1", 3, 60_000, { client })).toEqual({ ok: false, retryAfterS: 40 });
    expect(calls).toHaveLength(2);
    expect(calls[0].fn).toBe("rate_limit_hit");
    expect(calls[0].args.p_window_ms).toBe(60_000);
    expect(calls[0].args.p_key).toBe(sharedKey("alert:u1", SECRET));
    expect(String(calls[0].args.p_key).split(":")).toEqual(["alert", expect.not.stringMatching(/^u1$/)]);
  });

  it("stores no raw identity segment even when the HMAC happens to contain the id's characters", async () => {
    // This secret makes the base64url HMAC contain "u1": the old substring check failed on it (about 1.5% of random secrets).
    const COLLIDING = "collide-000000000000000000000054";
    vi.stubEnv("APP_SECRET", COLLIDING);
    const { client, calls } = fakeClient([{ data: [{ hits: 1, retry_after_ms: 60_000 }], error: null }]);
    await rateLimit("alert:u1", 3, 60_000, { client });
    const stored = String(calls[0].args.p_key);
    expect(stored).toBe(sharedKey("alert:u1", COLLIDING));
    expect(stored.split(":")).toHaveLength(2);
    expect(stored.split(":")).not.toContain("u1");
  });

  it("another instance's hits count: a fresh process sees the shared total, not its own zero", async () => {
    const { client } = fakeClient([{ data: [{ hits: 21, retry_after_ms: 500 }], error: null }]);
    expect(await rateLimit(`search:ip:${Math.random()}`, 20, 60_000, { client })).toEqual({ ok: false, retryAfterS: 1 });
  });

  it("falls back to the per-instance bucket on errors, timeouts or malformed replies, never to no limit", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const key = `fallback:${Math.random()}`;
    const { client } = fakeClient([
      { data: null, error: { message: "permission denied" } },
      new Error("The operation was aborted due to timeout"),
      { data: [{ hits: "x" }], error: null },
    ]);
    expect((await rateLimit(key, 2, 60_000, { client })).ok).toBe(true);
    expect((await rateLimit(key, 2, 60_000, { client })).ok).toBe(true);
    expect((await rateLimit(key, 2, 60_000, { client })).ok).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("without a shared store keeps the in-memory behaviour", async () => {
    const key = `memory:${Math.random()}`;
    expect((await rateLimit(key, 1, 60_000, { client: null })).ok).toBe(true);
    expect((await rateLimit(key, 1, 60_000, { client: null })).ok).toBe(false);
  });

  it("falls back to the per-instance bucket when the shared client cannot be constructed", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "not a url");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    createClient.mockImplementation(() => {
      throw new Error("Invalid supabaseUrl");
    });
    const key = `init:${Math.random()}`;
    await expect(rateLimit(key, 1, 60_000)).resolves.toEqual({ ok: true, retryAfterS: 0 });
    expect((await rateLimit(key, 1, 60_000)).ok).toBe(false);
    expect(createClient).toHaveBeenCalled();
  });

  it("rebuilds the cached client when the project URL or service key changes", async () => {
    const reply = { data: [{ hits: 1, retry_after_ms: 1000 }], error: null };
    createClient.mockImplementation(() => fakeClient([reply, reply, reply, reply]).client);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "key-a");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://a.supabase.co");
    await rateLimit(`cache:${Math.random()}`, 5, 60_000);
    await rateLimit(`cache:${Math.random()}`, 5, 60_000);
    expect(createClient).toHaveBeenCalledTimes(1);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://b.supabase.co");
    await rateLimit(`cache:${Math.random()}`, 5, 60_000);
    expect(createClient).toHaveBeenCalledTimes(2);
    expect(createClient.mock.calls[1][0]).toBe("https://b.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "key-b");
    await rateLimit(`cache:${Math.random()}`, 5, 60_000);
    expect(createClient).toHaveBeenCalledTimes(3);
  });

  it("fails closed for site-wide and security buckets when the configured shared store fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const key = `booking-check:all:${Math.random()}`;
    const { client } = fakeClient([{ data: null, error: { message: "connection refused" } }, new Error("The operation was aborted due to timeout"), { data: [{ hits: "x" }], error: null }]);
    expect(await rateLimit(key, 60, 60 * 60_000, { client, failClosed: true })).toEqual({ ok: false, retryAfterS: 60 });
    expect(await rateLimit(key, 60, 60 * 60_000, { client, failClosed: true })).toEqual({ ok: false, retryAfterS: 60 });
    expect(await rateLimit(key, 60, 10_000, { client, failClosed: true })).toEqual({ ok: false, retryAfterS: 10 });
    // Recovery: the next answer from the shared store is used again.
    const ok = fakeClient([{ data: [{ hits: 1, retry_after_ms: 1000 }], error: null }]);
    expect(await rateLimit(key, 60, 60 * 60_000, { client: ok.client, failClosed: true })).toEqual({ ok: true, retryAfterS: 0 });
  });

  it("fails closed when the configured shared client cannot be constructed", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "not a url");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    createClient.mockImplementation(() => {
      throw new Error("Invalid supabaseUrl");
    });
    expect((await rateLimit(`otp:ip:${Math.random()}`, 5, 15 * 60_000, { failClosed: true })).ok).toBe(false);
  });

  it("keeps fail-closed buckets on the in-memory limiter when no shared store is configured", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const key = `date-check:all:${Math.random()}`;
    expect((await rateLimit(key, 2, 60_000, { failClosed: true })).ok).toBe(true);
    expect((await rateLimit(key, 2, 60_000, { client: null, failClosed: true })).ok).toBe(true);
    expect((await rateLimit(key, 2, 60_000, { failClosed: true })).ok).toBe(false);
    expect(createClient).not.toHaveBeenCalled();
  });
});
