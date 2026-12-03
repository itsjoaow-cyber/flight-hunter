import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ session: null as null | { user: { id: string } }, xff: "203.0.113.9" }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": m.xff }) }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => m.session }));
import { clientIp, limitVisitor } from "./visitor";

const h = (o: Record<string, string>) => ({ get: (k: string) => o[k.toLowerCase()] ?? null });
let n = 0;
beforeEach(() => {
  m.session = null;
  m.xff = `203.0.113.${++n}`;
});

describe("clientIp", () => {
  it("ignores client-supplied x-forwarded-for entries and uses the one our proxy appended", () => {
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" }), {})).toBe("203.0.113.9");
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.9" }), {})).toBe("203.0.113.9");
  });

  it("counts several trusted proxies from the right (Cloudflare → nginx)", () => {
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.9, 172.70.1.1" }), { TRUSTED_PROXY_COUNT: "2" })).toBe("203.0.113.9");
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.9" }), { TRUSTED_PROXY_COUNT: "2" })).toBe("203.0.113.9");
  });

  it("prefers the host's trusted header, and falls back instead of pooling everyone when it is missing", () => {
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6", "cf-connecting-ip": "198.51.100.4" }), { TRUSTED_IP_HEADER: "CF-Connecting-IP" })).toBe("198.51.100.4");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" }), { TRUSTED_IP_HEADER: "cf-connecting-ip" })).toBe("203.0.113.9");
    warn.mockRestore();
  });

  it("falls back to x-real-ip, then a local key", () => {
    expect(clientIp(h({ "x-real-ip": "192.0.2.1" }), {})).toBe("192.0.2.1");
    expect(clientIp(h({}), {})).toBe("local");
  });
});

describe("limitVisitor", () => {
  it("signing in or switching accounts does not buy a fresh bucket for the same address", async () => {
    for (let i = 0; i < 3; i++) expect((await limitVisitor("t1", 3, 60_000)).ok).toBe(true);
    m.session = { user: { id: "ana" } };
    expect((await limitVisitor("t1", 3, 60_000)).ok).toBe(false);
    m.session = { user: { id: "ben" } };
    expect((await limitVisitor("t1", 3, 60_000)).ok).toBe(false);
  });

  it("a signed-in user keeps one bucket across addresses", async () => {
    m.session = { user: { id: "cleo" } };
    for (let i = 0; i < 2; i++) expect((await limitVisitor("t2", 2, 60_000)).ok).toBe(true);
    m.xff = "198.51.100.77"; // new address, same account
    expect((await limitVisitor("t2", 2, 60_000)).ok).toBe(false);
  });
});
