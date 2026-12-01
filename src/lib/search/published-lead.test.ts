import { describe, expect, it } from "vitest";
import { airports } from "@/lib/airports/server";
import { publishedRoute, publisherPost } from "./published-lead";

describe("published flight deals", () => {
  it("pre-fills a metro and a single-airport country from the Aruba lead", () => {
    expect(publishedRoute("jetBlue: New York – Aruba. $265 (Basic Economy) / $333 (Regular Economy). Roundtrip, including all Taxes", airports))
      .toEqual({ origin: "NYC", to: "AUA" });
  });

  it("recognizes an explicit airport code and a qualified city", () => {
    expect(publishedRoute("Airline: JFK – Porto, Portugal. $413. Roundtrip", airports))
      .toEqual({ origin: "JFK", to: "OPO" });
  });

  it("leaves ambiguous or absent airports for the traveller to choose", () => {
    expect(publishedRoute("Airline: New York – Europe. $413. Roundtrip", airports))
      .toEqual({ origin: "NYC", to: "" });
    expect(publishedRoute("Airline: New York – Brussels, Belgium. $413. Roundtrip", airports))
      .toEqual({ origin: "NYC", to: "" });
    expect(publishedRoute("Big weekend sale from New York", airports))
      .toEqual({ origin: "", to: "" });
  });

  it("keeps only links to publisher posts, without tracking parameters", () => {
    const post = "https://www.theflightdeal.com/2026/11/30/nyc-to-aruba/";
    expect(publisherPost(post + "?utm_source=feed")).toBe(post);
    expect(publisherPost("https://www.theflightdeal.com.evil.test/2026/11/30/nyc-to-aruba/")).toBeUndefined();
    expect(publisherPost("https://www.theflightdeal.com/redirect/?to=elsewhere")).toBeUndefined();
  });
});
