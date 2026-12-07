import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PublicDealsFeed } from "./public-deals-feed";

afterEach(() => vi.unstubAllGlobals());

describe("PublicDealsFeed", () => {
  it("renders the paused state without fetching or linking to the unlicensed feed", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const html = renderToStaticMarkup(createElement(PublicDealsFeed));
    expect(html).toContain("Curated deal feed is paused");
    expect(html).toContain("licensed sources");
    expect(html).not.toMatch(/theflightdeal|The Flight Deal|Loading published deals/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
