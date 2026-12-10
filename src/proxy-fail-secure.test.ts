import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type CookieList = { name: string; value: string; options?: Record<string, unknown> }[];
type ClientOptions = { cookies: { getAll: () => unknown; setAll: (list: CookieList) => void }; global?: { fetch?: typeof fetch } };

const getUser = vi.fn();
const createServerClient = vi.fn((url: string, key: string, opts: ClientOptions) => {
  void url;
  void key;
  return { auth: { getUser: () => getUser(opts) } };
});
vi.mock("@supabase/ssr", () => ({ createServerClient: (url: string, key: string, opts: ClientOptions) => createServerClient(url, key, opts) }));

const { proxy, config } = await import("./proxy");

const req = (path = "/deals") => new NextRequest(new URL(`https://nip.example${path}`), { headers: { cookie: "sb-access-token=secret-jwt-value" } });

describe("proxy fails securely when Supabase misbehaves", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    getUser.mockReset();
    createServerClient.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("an empty publishable key falls back to the anon key instead of hiding it", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon_test_key");
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    await proxy(req());
    expect(createServerClient).toHaveBeenCalledTimes(1);
    expect(createServerClient.mock.calls[0][1]).toBe("anon_test_key");
  });

  it("does nothing (no Supabase call) when Supabase is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const res = await proxy(req());
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(createServerClient).not.toHaveBeenCalled();
  });

  it("a throwing getUser() lets the page continue, sets no auth cookies, and logs a tagged warning without secrets", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // Supabase may stage refreshed cookies before failing: they must not be sent.
    getUser.mockImplementation(async (opts: ClientOptions) => {
      opts.cookies.setAll([{ name: "sb-access-token", value: "refreshed-secret", options: { path: "/" } }]);
      throw new Error("fetch failed for token secret-jwt-value");
    });
    const res = await proxy(req());
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.cookies.getAll()).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    const logged = warn.mock.calls.flat().map(String).join(" ");
    expect(logged).toContain("[proxy]");
    expect(logged).not.toContain("secret-jwt-value");
    expect(logged).not.toContain("refreshed-secret");
  });

  it("a hanging getUser() times out instead of stalling every page", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    getUser.mockImplementation(() => new Promise(() => {}));
    const pending = proxy(req());
    await vi.advanceTimersByTimeAsync(10_000);
    const res = await pending;
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("gives Supabase a fetch that really aborts the request at the timeout", async () => {
    vi.useFakeTimers();
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    await proxy(req());
    const timedFetch = createServerClient.mock.calls[0][2].global?.fetch;
    expect(timedFetch).toBeTypeOf("function");
    const seen: AbortSignal[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: unknown, init?: RequestInit) => (seen.push(init!.signal!), new Response("{}"))));
    await timedFetch!("https://project.supabase.co/auth/v1/user", { headers: { a: "b" } });
    expect(seen[0].aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(5_001);
    expect(seen[0].aborted).toBe(true);
    // A caller's own signal still works.
    const caller = new AbortController();
    await timedFetch!("https://project.supabase.co/auth/v1/user", { signal: caller.signal });
    caller.abort();
    expect(seen[1].aborted).toBe(true);
    vi.unstubAllGlobals();
  });

  it("a successful refresh still forwards the refreshed cookies", async () => {
    getUser.mockImplementation(async (opts: ClientOptions) => {
      opts.cookies.setAll([{ name: "sb-access-token", value: "fresh", options: { path: "/" } }]);
      return { data: { user: { id: "u1" } }, error: null };
    });
    const res = await proxy(req());
    expect(res.cookies.get("sb-access-token")?.value).toBe("fresh");
  });
});

describe("proxy matcher", () => {
  // Next's own matcher logic (next/experimental/testing/server), not a hand-rolled regex.
  const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });

  it("never runs (or calls Supabase) for health probes", () => {
    expect(matches("/api/health")).toBe(false);
    expect(matches("/api/health/detail")).toBe(false);
  });

  it("is an exact exclusion: similar paths still run the proxy", () => {
    expect(matches("/api/healthz")).toBe(true);
    expect(matches("/api/healthcheck")).toBe(true);
  });

  it("still runs for pages and other API routes", () => {
    expect(matches("/")).toBe(true);
    expect(matches("/deals")).toBe(true);
    expect(matches("/api/public-deals")).toBe(true);
    expect(matches("/_next/static/chunk.js")).toBe(false);
  });
});
