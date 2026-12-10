import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { featuredTrip, type FeaturedTrip } from "@/lib/home/featured";
import type { Deal } from "@/lib/types";
import { dateRange, HomeDealFeed, HomeFareTrend, HomePriceCalendar, HomeRouteCard, HomeTripSummary, routeFacts, trendPoints, weekRows } from "./home-panels";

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
    for (const panel of [HomeDealFeed, HomePriceCalendar, HomeTripSummary, HomeFareTrend]) {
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
    const cta = html(HomeTripSummary, trip);
    expect(text(cta)).toMatch(/from \$412\s+sample data/);
    // The qualifier is visible text next to the amount, never screen-reader-only.
    expect(cta).not.toContain("sr-only");
  });

  it("deal feed is a compact table: every row keeps its data-kind badge, and price coverage is always stated", () => {
    const mk = (id: string, extra: Partial<Deal> = {}) => ({ id, provider: "demo", providerName: "Demo data", dataKind: "sample", origin: "JFK", destination: "LIS", departDate: "2027-01-03", returnDate: "2027-01-10", priceTotal: 412, currency: "USD", adults: 2, cabin: "economy", stops: 0, durationMinutes: 435, fetchedAt: "2027-01-01T00:00:00Z", bookingUrl: "https://example.com", bookingLabel: "x", ...extra }) as Deal;
    const trip = (deals: Deal[]): FeaturedTrip => ({ ...base, sample: { deals, days: [], currency: "USD" } });
    const uniform = text(html(HomeDealFeed, trip([mk("a"), mk("b", { stops: 1 })])));
    expect(uniform).toMatch(/Flight\s+Departs\s+Arrives\s+Fare/);
    expect(uniform.match(/Sample data/g)!.length).toBe(3); // header badge + one per row
    expect(uniform).toContain("Fares are the price total · coverage unknown · 2 travellers.");
    // Mixed coverage: no shared footnote, each row says what its price covers.
    const mixed = text(html(HomeDealFeed, trip([mk("a"), mk("b", { adults: 1 })])));
    expect(mixed).not.toContain("Fares are the");
    expect(mixed.match(/price total · coverage unknown/g)!.length).toBeGreaterThanOrEqual(4); // visible + sr-only heading per row
  });

  it("fare chart never claims price history or savings; demo mode labels its sample line", () => {
    expect(text(html(HomeFareTrend, base))).toContain("The trend fills in after you search this route.");
    const trip: FeaturedTrip = { ...base, sample: { deals: [], days: [{ date: "2027-01-01", price: 500 }, { date: "2027-01-02" }, { date: "2027-01-03", price: 420 }], currency: "USD" } };
    const out = text(html(HomeFareTrend, trip));
    expect(out).toContain("Sample data");
    expect(out).toMatch(/\$420\s+lowest sample fare in window/);
    expect(out).not.toMatch(/below similar|price history/i);
  });

  it("trend points span the box with the cheapest fare lowest on screen; ranges compact within a month", () => {
    expect(trendPoints([])).toEqual([]);
    const pts = trendPoints([500, 420], 100, 50);
    expect(pts[0]).toEqual([0, 4]);
    expect(pts[1]).toEqual([100, 46]);
    expect(dateRange("2027-01-22", "2027-01-31")).toBe("22–31 Jan");
    expect(dateRange("2027-01-05", "2027-02-04")).toBe("5 Jan – 4 Feb");
  });
});

describe("home price calendar height", () => {
  // 2027-01-09 is a Saturday: 5 pad cells + 31 days = 6 week rows. 2027-01-06 is a Wednesday: 2 + 31 = 5 rows.
  const window = (start: string, end: string): FeaturedTrip => ({ ...base, windowStart: start, windowEnd: end });
  it("uses shorter cells only when the 31-day window needs six week rows, so the rail fits the 1024 frame on any date", () => {
    expect(html(HomePriceCalendar, window("2027-01-09", "2027-02-08"))).toContain("min-h-9");
    expect(html(HomePriceCalendar, window("2027-01-09", "2027-02-08"))).not.toContain("min-h-10");
    expect(html(HomePriceCalendar, window("2027-01-06", "2027-02-05"))).toContain("min-h-10");
    expect(html(HomePriceCalendar, window("2027-01-06", "2027-02-05"))).not.toContain("min-h-9");
  });
});

describe("home route card", () => {
  const mk = (id: string, extra: Partial<Deal> = {}) => ({ id, provider: "demo", providerName: "Demo data", dataKind: "sample", origin: "JFK", destination: "LIS", departDate: "2027-01-03", returnDate: "2027-01-10", priceTotal: 412, currency: "USD", adults: 2, cabin: "economy", stops: 1, durationMinutes: 600, fetchedAt: "2027-01-01T00:00:00Z", bookingUrl: "https://example.com", bookingLabel: "x", ...extra }) as Deal;
  const trip = (deals: Deal[]): FeaturedTrip => ({ ...base, sample: { deals, days: [], currency: "USD" } });

  it("routeFacts picks the shortest stated duration and reports a nonstop only when one exists", () => {
    expect(routeFacts([mk("a"), mk("b", { durationMinutes: 435, stops: 0 }), mk("c", { durationMinutes: undefined })])).toMatchObject({ fastest: { id: "b" }, nonstop: true });
    expect(routeFacts([mk("a")]).nonstop).toBe(false);
    expect(routeFacts([]).fastest).toBeUndefined();
  });

  it("states facts only from the fares visible in the feed, labelled as sample data, and never a distance", () => {
    const hidden = mk("e", { durationMinutes: 200, stops: 0 });
    const out = text(html(HomeRouteCard, trip([mk("a"), mk("b"), mk("c"), mk("d", { durationMinutes: 500 }), hidden])));
    expect(out).toContain("8h 20m");
    expect(out).not.toContain("3h 20m");
    expect(out).not.toContain("Nonstop in the feed");
    expect(out).toContain("Sample data");
    expect(out).not.toMatch(/km|miles|Distance/i);
    expect(text(html(HomeRouteCard, trip([mk("a", { stops: 0 })])))).toContain("Nonstop in the feed");
  });

  it("live mode states no flight facts and links to a real search", () => {
    const out = html(HomeRouteCard, base);
    expect(text(out)).not.toMatch(/\d+h|Nonstop|Sample data/);
    expect(out).toContain('href="/search?origin=NYC&amp;to=LIS"');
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
    // The six-week layout keeps its shorter rows so the rail fits the 1024 frame.
    expect(out).toContain("min-h-9");
    expect(out).not.toContain("min-h-10");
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
