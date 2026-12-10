import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { featuredTrip, type FeaturedTrip } from "@/lib/home/featured";
import type { Deal } from "@/lib/types";
import { HomeDealFeed, HomePriceCalendar, HomeTripSummary, weekRows } from "./home-panels";

const base: FeaturedTrip = {
  query: new URLSearchParams({ origin: "NYC", to: "LIS" }),
  from: { code: "NYC", city: "New York" },
  to: { code: "LIS", city: "Lisbon" },
  windowStart: "2027-01-01",
  windowEnd: "2027-01-07",
  sample: null,
};
const html = (el: (p: { trip: FeaturedTrip }) => React.ReactNode, trip: FeaturedTrip) => renderToStaticMarkup(createElement(el, { trip }));
const text = (s: string) => s.replace(/<[^>]+>/g, " ");

describe("desktop home panels", () => {
  it("live mode (no sample) shows no prices anywhere, only paths to a real search", () => {
    for (const panel of [HomeDealFeed, HomePriceCalendar, HomeTripSummary]) {
      const out = html(panel, base);
      expect(text(out)).not.toMatch(/\$\d|USD|Sample data/);
    }
    expect(html(HomeDealFeed, base)).toContain('href="/search?origin=NYC&amp;to=LIS"');
    const cal = text(html(HomePriceCalendar, base));
    expect(cal).toContain("Search this route to see available fares in the results.");
    expect(cal).not.toMatch(/Prices fill in|no fare\b/);
  });

  it("demo mode labels every price as sample data", () => {
    const d = { id: "a", provider: "demo", providerName: "Demo data", dataKind: "sample", origin: "JFK", destination: "LIS", departDate: "2027-01-03", returnDate: "2027-01-10", priceTotal: 412, currency: "USD", adults: 2, cabin: "economy", stops: 0, durationMinutes: 435, fetchedAt: "2027-01-01T00:00:00Z", bookingUrl: "https://example.com", bookingLabel: "x" } as Deal;
    const trip: FeaturedTrip = { ...base, sample: { deals: [d], days: [{ date: "2027-01-03", price: 412 }], currency: "USD" } };
    expect(text(html(HomeDealFeed, trip))).toContain("Sample data");
    expect(text(html(HomePriceCalendar, trip))).toContain("Sample data");
    const summary = html(HomeTripSummary, trip);
    expect(text(summary)).toMatch(/from \$412\s+sample/);
    // The qualifier must be visible to sighted users, not screen-reader-only.
    expect(summary).toMatch(/data-testid="trip-summary-sample"(?![^>]*sr-only)/);
  });

  it("groups calendar cells into one ARIA row per week under seven headers", () => {
    // 2027-01-09 is a Saturday: a 31-day window needs six weeks.
    const days = Array.from({ length: 31 }, (_, i) => ({ date: new Date(Date.UTC(2027, 0, 9 + i)).toISOString().slice(0, 10) }));
    const weeks = weekRows(days);
    expect(weeks).toHaveLength(6);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0].slice(0, 5)).toEqual([null, null, null, null, null]);
    expect(weeks[0][5]?.date).toBe("2027-01-09");
    const out = html(HomePriceCalendar, { ...base, windowStart: days[0].date, windowEnd: days[30].date });
    const rows = out.split('role="row"').slice(1);
    expect(rows).toHaveLength(1 + 6); // header row + six weeks
    for (const row of rows) expect(row.split(/role="(?:cell|columnheader)"/).length - 1).toBe(7);
  });
});

describe("desktop home calendar with a configured provider", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("renders no prices and points to search results", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "fixture-key-never-called");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const trip = await featuredTrip(new Date("2027-01-01T12:00:00Z"));
    expect(trip.sample).toBeNull();
    const out = text(html(HomePriceCalendar, trip));
    expect(out).toContain("Search this route to see available fares in the results.");
    expect(out).not.toMatch(/Sample data|USD|Lowest in window/);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
