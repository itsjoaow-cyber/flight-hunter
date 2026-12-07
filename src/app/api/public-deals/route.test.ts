import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => vi.unstubAllGlobals());

describe("GET /api/public-deals", () => {
  it("never requests theflightdeal.com (or anything else) and reports the feed as paused", async () => {
    const fetchMock = vi.fn(async () => new Response("<rss><channel></channel></rss>"));
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ status: "paused", deals: [] });
    expect(JSON.stringify(body)).not.toMatch(/theflightdeal/i);
  });
});
