import { describe, expect, it } from "vitest";
import { detailAuthorized } from "./token";

const TOKEN = "t0k3n-".repeat(6); // 36 characters

describe("detailAuthorized", () => {
  it("accepts exactly the configured bearer token", () => {
    expect(detailAuthorized(`Bearer ${TOKEN}`, { HEALTH_TOKEN: TOKEN })).toBe(true);
    expect(detailAuthorized(`bearer ${TOKEN}`, { HEALTH_TOKEN: TOKEN })).toBe(true);
  });

  it("rejects a missing, malformed, wrong, truncated or extended token", () => {
    const env = { HEALTH_TOKEN: TOKEN };
    for (const h of [null, undefined, "", TOKEN, `Basic ${TOKEN}`, "Bearer ", `Bearer ${TOKEN.slice(0, -1)}`, `Bearer ${TOKEN}x`, `Bearer ${"y".repeat(36)}`, `Bearer ${TOKEN} extra`]) {
      expect(detailAuthorized(h, env), String(h)).toBe(false);
    }
  });

  it("disables detail entirely when HEALTH_TOKEN is unset, empty or shorter than 32 characters", () => {
    expect(detailAuthorized(`Bearer ${TOKEN}`, {})).toBe(false);
    expect(detailAuthorized("Bearer ", { HEALTH_TOKEN: "" })).toBe(false);
    const short = "s".repeat(31);
    expect(detailAuthorized(`Bearer ${short}`, { HEALTH_TOKEN: short })).toBe(false);
  });
});
