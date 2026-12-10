import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined), getAll: () => [] }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const getUser = vi.fn();
const createSupabaseServerClient = vi.fn(async () => ({ auth: { getUser } }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }));

const { getSession } = await import("./session");
const { isDemoAuth } = await import("@/lib/env");
const { DEMO_COOKIE, signToken } = await import("./sign");
const { DEMO_PERSONAS } = await import("@/lib/store/demo-db");

const userA = { id: "user-a", email: "a@example.com", user_metadata: { display_name: "A" } };

describe("getSession() fails securely when Supabase misbehaves", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    jar.clear();
    getUser.mockReset();
    createSupabaseServerClient.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("an error from getUser() is signed out", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthRetryableFetchError", message: "fetch failed", status: 0 } });
    await expect(getSession()).resolves.toBeNull();
  });

  it("an error alongside a user object is still signed out", async () => {
    getUser.mockResolvedValue({ data: { user: userA }, error: { name: "AuthApiError", message: "bad jwt", status: 401 } });
    await expect(getSession()).resolves.toBeNull();
  });

  it("a throwing getUser() is signed out (never crashes the page) and logs a tagged warning without secrets", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    getUser.mockRejectedValue(new Error("network down; token=secret-jwt-value"));
    await expect(getSession()).resolves.toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    const logged = warn.mock.calls.flat().map(String).join(" ");
    expect(logged).toContain("[auth]");
    expect(logged).not.toContain("secret-jwt-value");
  });

  it("a throwing Supabase client constructor is signed out", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    createSupabaseServerClient.mockRejectedValueOnce(new Error("bad url"));
    await expect(getSession()).resolves.toBeNull();
  });

  it("an outage never enables the demo personas, even with a valid demo cookie", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    jar.set(DEMO_COOKIE, signToken("demo-session", DEMO_PERSONAS[0].id));
    getUser.mockRejectedValue(new Error("outage"));
    expect(isDemoAuth()).toBe(false); // depends only on configuration
    await expect(getSession()).resolves.toBeNull();
    expect(isDemoAuth()).toBe(false);
  });

  it("never reuses a previous request's user after a later failure", async () => {
    getUser.mockResolvedValueOnce({ data: { user: userA }, error: null });
    const first = await getSession();
    expect(first?.user.id).toBe("user-a");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    getUser.mockRejectedValueOnce(new Error("outage"));
    await expect(getSession()).resolves.toBeNull();
    getUser.mockResolvedValueOnce({ data: { user: null }, error: { name: "AuthRetryableFetchError", message: "x", status: 0 } });
    await expect(getSession()).resolves.toBeNull();
  });
});
