import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Deal, SavedDeal } from "@/lib/types";
import { HomeShortlist, type HomeShortlistItem } from "./home-shortlist";

const deal = (extra: Partial<Deal> = {}) =>
  ({ id: "d1", provider: "duffel", providerName: "Duffel", dataKind: "cached", origin: "JFK", destination: "LIS", departDate: "2027-01-22", returnDate: "2027-01-31", priceTotal: 412, priceIsEstimate: false, currency: "USD", adults: 2, cabin: "economy", stops: 0, durationMinutes: 435, carrier: "TAP Air Portugal", flightNumbers: ["TP 202"], departTime: "22:15", arriveTime: "10:30", arriveDayOffset: 1, fetchedAt: new Date().toISOString(), bookingUrl: "https://example.com", bookingLabel: "x", ...extra }) as Deal;
const saved = (d: Deal): SavedDeal => ({ id: "s1", ownerId: "u1", groupId: null, deal: d, note: null, createdAt: "2027-01-01T00:00:00Z" });
const render = (signedIn: boolean, item: HomeShortlistItem | null) => renderToStaticMarkup(createElement(HomeShortlist, { signedIn, item }));
const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("home shortlist (Concept C panel foot)", () => {
  it("signed out: an empty state with a sign-in link and no fare or price", () => {
    const out = render(false, null);
    expect(out).toContain('href="/login"');
    expect(text(out)).not.toMatch(/\$\d|View all/);
  });

  it("signed in with nothing saved: an empty state, no price", () => {
    const out = text(render(true, null));
    expect(out).toContain("View all");
    expect(out).not.toMatch(/\$\d/);
  });

  it("shows the newest shortlisted fare with its own data-kind badge, price wording and freshness", () => {
    const out = render(true, { saved: saved(deal()), fromCity: "New York", toCity: "Lisbon" });
    const t = text(out);
    expect(out).toContain('href="/deals/s1"');
    expect(t).toMatch(/TAP Air Portugal .*TP 202/);
    expect(t).toMatch(/New York JFK 22:15/);
    expect(t).toMatch(/Lisbon LIS 10:30 \+1/);
    expect(t).toContain("7h 15m · Nonstop");
    expect(t).toContain("Economy · 2 travellers");
    expect(t).toContain("Cached price");
    expect(t).toContain("$412");
    expect(t).toMatch(/round-trip fare total|price total · coverage unknown/);
    expect(t).toContain("as shortlisted");
    expect(t).toMatch(/via Duffel/);
  });

  it("never calls a snapshot tracked, and never adds a savings claim", () => {
    const t = text(render(true, { saved: saved(deal({ dataKind: "sample", provider: "demo", providerName: "Demo data" })), fromCity: "New York", toCity: "Lisbon" }));
    expect(t).not.toMatch(/tracked|below similar|% off/i);
    expect(t).toContain("Sample data");
  });
});
