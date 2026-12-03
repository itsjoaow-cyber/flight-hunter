import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/types";
import { DealCard } from "./deal-card";

const deal = (extra: Partial<Deal> = {}): Deal => ({
  id: "fixture",
  provider: "fixture",
  providerName: "Fixture",
  dataKind: "live",
  priceEvidence: "current_quote",
  origin: "JFK",
  destination: "AUA",
  departDate: "2027-03-05",
  returnDate: "2027-03-08",
  priceTotal: 500,
  priceIsEstimate: false,
  currency: "USD",
  adults: 2,
  cabin: "economy",
  stops: 1,
  fetchedAt: "2026-12-03T00:00:00Z",
  bookingUrl: "",
  bookingLabel: "fixture",
  ...extra,
});

const render = (d: Deal) => renderToStaticMarkup(createElement(DealCard, { deal: d }));

describe("DealCard connection protection", () => {
  it("renders every connecting-itinerary evidence state in plain language", () => {
    expect(render(deal({ connectionProtection: "protected" }))).toContain("Protected connection");

    const selfTransfer = render(deal({ connectionProtection: "self_transfer" }));
    expect(selfTransfer).toContain("Self-transfer");
    expect(selfTransfer).toContain("separate tickets");

    expect(render(deal({ connectionProtection: "unknown" }))).toContain("Connection protection unknown");
    expect(render(deal({ connectionProtection: undefined }))).toContain("Connection protection unknown");
  });

  it("does not show a connection warning for a nonstop itinerary", () => {
    const html = render(deal({ stops: 0, connectionProtection: "unknown" }));
    expect(html).not.toContain("Connection protection");
    expect(html).not.toContain("Self-transfer");
    expect(html).not.toContain("Protected connection");
  });
});
