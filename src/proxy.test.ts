import { describe, expect, it } from "vitest";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { config } from "./proxy";

const runs = (url: string) => unstable_doesMiddlewareMatch({ config, url });

describe("auth proxy matcher", () => {
  it("skips exactly the health probe and static assets", () => {
    expect(runs("/api/health")).toBe(false);
    expect(runs("/api/health?probe=1")).toBe(false);
    expect(runs("/_next/static/chunk.js")).toBe(false);
    expect(runs("/brand/logo.svg")).toBe(false);
  });

  it("still runs for every other path, including look-alikes of the health path", () => {
    for (const url of ["/", "/search", "/saved", "/api/healthz", "/api/health/extra", "/api/health-check", "/api/other"]) expect(runs(url), url).toBe(true);
  });
});
