import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
import { clientIp } from "./visitor";

const h = (o: Record<string, string>) => ({ get: (k: string) => o[k.toLowerCase()] ?? null });

describe("clientIp", () => {
  it("ignores client-supplied x-forwarded-for entries and uses the one our proxy appended", () => {
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" }), {})).toBe("203.0.113.9");
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.9" }), {})).toBe("203.0.113.9");
  });

  it("prefers the host's trusted header when configured", () => {
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6", "cf-connecting-ip": "198.51.100.4" }), { TRUSTED_IP_HEADER: "CF-Connecting-IP" })).toBe("198.51.100.4");
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6" }), { TRUSTED_IP_HEADER: "cf-connecting-ip" })).toBe("unknown");
  });

  it("falls back to x-real-ip, then a local key", () => {
    expect(clientIp(h({ "x-real-ip": "192.0.2.1" }), {})).toBe("192.0.2.1");
    expect(clientIp(h({}), {})).toBe("local");
  });
});
