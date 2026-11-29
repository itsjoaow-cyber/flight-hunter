import { describe, expect, it } from "vitest";
import { rateLimit } from "@/lib/rate-limit";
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
