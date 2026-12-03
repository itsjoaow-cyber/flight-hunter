import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signToken } from "@/lib/auth/sign";
import { ProviderError } from "@/lib/providers/types";
import type { Deal, SearchInput } from "@/lib/types";

const mocks = vi.hoisted(() => ({
  refreshDuffelTotal: vi.fn(),
  checkSerpBooking: vi.fn(),
  canRecheckPublicFare: vi.fn(),
  listSerpReturns: vi.fn(),
  ip: { current: "203.0.113.1" },
}));

// Supplier I/O is mocked; token signing and rate limiting are real.
vi.mock("@/lib/providers/duffel", () => ({ refreshDuffelTotal: mocks.refreshDuffelTotal }));
vi.mock("@/lib/providers/serpapi", () => ({
  BOOKING_HANDOFF_TTL_MS: 120_000,
  checkSerpBooking: mocks.checkSerpBooking,
  canRecheckPublicFare: mocks.canRecheckPublicFare,
  listSerpReturns: mocks.listSerpReturns,
}));
vi.mock("@/lib/providers", () => ({ runSearch: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock("@/lib/airports/server", () => ({ airports: { area: (c: string) => [c] } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": mocks.ip.current }),
  cookies: async () => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }),
}));

import { getSession } from "@/lib/auth/session";
import { runSearch } from "@/lib/providers";
import { MemoryStore, emptyDb } from "@/lib/store/memory";
import { checkAirlineBooking, checkAllAlerts, checkTwinBooking, refreshCheckout, refreshOffer } from "./actions";

let seq = 0;
const uniq = () => `${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
/** Fresh client IP per call so the per-client limiter never interferes unless a test wants it to. */
const freshIp = () => {
  mocks.ip.current = `198.51.100.${seq++ % 250}-${uniq()}`;
};

function makeDeal(overrides: Partial<Deal> = {}): Deal {
  return {
    id: `duffel:off_${uniq()}`,
    provider: "duffel",
    providerName: "Duffel",
    dataKind: "test",
    origin: "EWR",
    destination: "LAX",
    departDate: "2026-12-29",
    returnDate: "2027-01-05",
    priceTotal: 586.66,
    priceIsEstimate: false,
    currency: "USD",
    adults: 2,
    cabin: "economy",
    stops: 0,
    fetchedAt: "2026-12-01T10:00:00.000Z",
    bookingUrl: "https://example.test/search",
    bookingLabel: "Search",
    ...overrides,
  };
}

function form(token: string): FormData {
  const fd = new FormData();
  fd.set("token", token);
  return fd;
}

const signed = (deal: Deal) => signToken("deal", JSON.stringify(deal));

beforeEach(() => {
  mocks.refreshDuffelTotal.mockReset();
  mocks.checkSerpBooking.mockReset();
  mocks.canRecheckPublicFare.mockReset();
  mocks.listSerpReturns.mockReset();
  freshIp();
});

it("rechecks a signed public round trip without opening the return picker or exposing the supplier token", async () => {
  const deal = makeDeal({ provider: "ignav", providerName: "Ignav", searchOnly: true, dataKind: "cached" });
  mocks.canRecheckPublicFare.mockReturnValue(true);
  const fare = { seller: "JetBlue", airline: true, fareBrand: "Main", price: 590, baggage: ["Carry-on"], terms: ["Change fee"], handoffToken: "supplier-only" };
  mocks.checkSerpBooking.mockResolvedValue({ options: [fare], expiresAt: new Date(Date.now() + 120_000).toISOString() });
  expect(await checkAirlineBooking({}, form("invalid"))).toHaveProperty("error");
  const withReturn = form(signed(deal));
  withReturn.set("ret", "substitute");
  expect(await checkAirlineBooking({}, withReturn)).toHaveProperty("error");
  expect(mocks.checkSerpBooking).not.toHaveBeenCalled();
  const result = await checkAirlineBooking({}, form(signed(deal)));
  expect(result.returns).toBeUndefined();
  const token = result.check!.options[0].handoffToken!;
  expect(token).not.toBe("supplier-only");
  expect(mocks.listSerpReturns).not.toHaveBeenCalled();
  expect(mocks.checkSerpBooking).toHaveBeenCalledWith(deal, expect.any(AbortSignal));
  await expect(refreshCheckout(token)).resolves.toEqual({ handoff: "supplier-only" });
});

describe("refreshOffer", () => {
  it("accepts a validly signed Duffel offer and returns the supplier confirmation", async () => {
    const deal = makeDeal();
    mocks.refreshDuffelTotal.mockResolvedValueOnce("Price confirmed: $586.66 total.");

    const res = await refreshOffer({}, form(signed(deal)));

    expect(res).toEqual({ ok: "Price confirmed: $586.66 total." });
    expect(mocks.refreshDuffelTotal).toHaveBeenCalledTimes(1);
    expect(mocks.refreshDuffelTotal).toHaveBeenCalledWith(deal);
  });

  it("rejects invalid tokens before any supplier I/O", async () => {
    const deal = makeDeal();
    const good = signed(deal);
    const sig = good.slice(good.lastIndexOf("."));
    const tampered = Buffer.from(JSON.stringify({ ...deal, priceTotal: 1 })).toString("base64url") + sig;
    const wrongPurpose = signToken("demo-session", JSON.stringify(deal));

    for (const token of [tampered, wrongPurpose, "garbage", "", `${good}x`]) {
      const res = await refreshOffer({}, form(token));
      expect(res).toEqual({ error: "Run the search again to refresh this offer." });
    }
    const missing = await refreshOffer({}, new FormData());
    expect(missing).toEqual({ error: "Run the search again to refresh this offer." });

    expect(mocks.refreshDuffelTotal).not.toHaveBeenCalled();
  });

  it("throttles a single offer at 15 checks per minute, even across clients", async () => {
    const deal = makeDeal();
    const token = signed(deal);
    mocks.refreshDuffelTotal.mockResolvedValue("Price confirmed.");

    for (let i = 0; i < 15; i++) {
      freshIp();
      expect(await refreshOffer({}, form(token))).toEqual({ ok: "Price confirmed." });
    }
    expect(mocks.refreshDuffelTotal).toHaveBeenCalledTimes(15);

    freshIp();
    expect(await refreshOffer({}, form(token))).toEqual({
      error: "Please wait a minute before checking another offer.",
    });
    expect(mocks.refreshDuffelTotal).toHaveBeenCalledTimes(15);

    // A different offer is not affected by the throttled one.
    freshIp();
    expect(await refreshOffer({}, form(signed(makeDeal())))).toEqual({ ok: "Price confirmed." });
    expect(mocks.refreshDuffelTotal).toHaveBeenCalledTimes(16);
  });

  it("maps supplier throttling to a customer-safe message", async () => {
    mocks.refreshDuffelTotal.mockRejectedValueOnce(
      new ProviderError("rate_limited", "Duffel 429: internal request id req_secret_123"),
    );

    const res = await refreshOffer({}, form(signed(makeDeal())));

    expect(res).toEqual({ error: "The supplier is busy. Try again shortly." });
    expect(JSON.stringify(res)).not.toMatch(/429|req_secret|Duffel/);
  });

  it("maps supplier auth rejection to a customer-safe message", async () => {
    mocks.refreshDuffelTotal.mockRejectedValueOnce(
      new ProviderError("auth", "Duffel 401: invalid token duffel_test_abc"),
    );

    const res = await refreshOffer({}, form(signed(makeDeal())));

    expect(res).toEqual({ error: "Supplier price checks are temporarily unavailable." });
    expect(JSON.stringify(res)).not.toMatch(/401|token|duffel_test/);
  });
});


describe("checkAirlineBooking cache", () => {
  it("carries the selected return segments through the signed booking action", async () => {
    const offer = makeDeal({ provider: "serpapi", dataKind: "live" });
    const segment = { flight: "AA 1", segmentKey: "return-segment" };
    mocks.listSerpReturns.mockResolvedValue([{ segments: [segment], bookingToken: "return_token_123", price: 600 }]);
    const fd = form(signed(offer));
    const choices = await checkAirlineBooking({}, fd);
    fd.set("ret", choices.returns![0].token);
    mocks.checkSerpBooking.mockRejectedValue(new ProviderError("unavailable", "The return flights changed"));
    const result = await checkAirlineBooking(choices, fd);
    expect(mocks.checkSerpBooking).toHaveBeenCalledWith(offer, expect.anything(), expect.objectContaining({
      bookingToken: "return_token_123", flights: ["AA 1"], segmentKeys: ["return-segment"],
    }));
    expect(result.error).toMatch(/return flights changed/);
    expect(result.check).toBeUndefined();
  });

  it("expires before the checkout handoff so a refresh cannot reuse an expired quote", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T16:00:00.000Z"));
    try {
      const deal = makeDeal({
        id: `serpapi:${uniq()}`,
        provider: "serpapi",
        providerName: "Google Flights via SerpApi",
        dataKind: "live",
        providerRef: "b:booking_token_abc123",
        returnDate: undefined,
      });
      const checked = () => {
        const now = Date.now();
        return {
          checkedAt: new Date(now).toISOString(),
          expiresAt: new Date(now + 120_000).toISOString(),
          currency: deal.currency,
          adults: deal.adults,
          searchedPrice: deal.priceTotal,
          segments: [],
          options: [],
          notes: [],
        };
      };
      mocks.checkSerpBooking.mockImplementation(async () => checked());
      const input = form(signed(deal));

      await checkAirlineBooking({}, input);
      vi.advanceTimersByTime(114_999);
      await checkAirlineBooking({}, input);
      expect(mocks.checkSerpBooking).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(2);
      const refreshed = await checkAirlineBooking({}, input);
      expect(mocks.checkSerpBooking).toHaveBeenCalledTimes(2);
      expect(refreshed.check?.checkedAt).toBe("2026-12-01T16:01:55.001Z");
      expect(Date.parse(refreshed.check!.expiresAt) - Date.parse(refreshed.check!.checkedAt)).toBe(120_000);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("checkTwinBooking", () => {
  const serp = (market: "us" | "br", extra: Partial<Deal> = {}) =>
    makeDeal({ provider: "serpapi", dataKind: "live", market, origin: "JFK", destination: "AUA", departDate: "2027-03-05", returnDate: "2027-03-08", flightNumbers: ["AA 1444", "AA 616"], segmentKeys: ["out1", "out2"], providerRef: `d:${uniq()}tokenxx`, ...extra });
  const twinForm = (a: Deal, b: Deal, flights: string) => {
    const fd = form(signed(a));
    fd.set("twin", signed(b));
    fd.set("flights", flights);
    fd.set("ret", signToken("serp-return", JSON.stringify({ quoteKey: createHash("sha256").update(JSON.stringify(a)).digest("hex"), segmentKeys: ["AA 1293", "AA 1357"] })));
    return fd;
  };
  const seg = (flight: string) => ({ flight, segmentKey: flight, airline: "American", from: "X", to: "Y", depart: "2027-03-08 15:45", arrive: "18:00" });

  it("checks the same picked return in the other market with at most two supplier calls", async () => {
    mocks.listSerpReturns.mockResolvedValue([
      { segments: [seg("AA 1028"), seg("AA 2077")], price: 600, bookingToken: "other" },
      { segments: [seg("AA 1293"), seg("AA 1357")], price: 610, bookingToken: "picked" },
    ]);
    mocks.checkSerpBooking.mockResolvedValue({ market: "br" });
    const twin = serp("br");
    const r = await checkTwinBooking({}, twinForm(serp("us"), twin, "AA 1444,AA 616,AA 1293,AA 1357"));
    expect(r).toEqual({ check: { market: "br" } });
    expect(mocks.checkSerpBooking).toHaveBeenCalledWith(twin, expect.anything(), { bookingToken: "picked", price: 610, flights: ["AA 1293", "AA 1357"], segmentKeys: ["AA 1293", "AA 1357"] });
    expect(mocks.listSerpReturns).toHaveBeenCalledTimes(1);
  });

  it("refuses different trips, the same market, a different outbound, or an unsold return without a booking call", async () => {
    mocks.listSerpReturns.mockResolvedValue([{ segments: [seg("AA 1028")], price: 600, bookingToken: "other" }]);
    const flights = "AA 1444,AA 616,AA 1293,AA 1357";
    expect((await checkTwinBooking({}, twinForm(serp("us"), serp("us"), flights))).error).toMatch(/not the same trip/);
    expect((await checkTwinBooking({}, twinForm(serp("us"), serp("br", { adults: 1 }), flights))).error).toMatch(/not the same trip/);
    expect((await checkTwinBooking({}, twinForm(serp("us"), serp("br"), "AA 9,AA 616,AA 1293"))).error).toMatch(/not the same trip/);
    expect((await checkTwinBooking({}, twinForm(serp("us"), serp("br"), flights))).error).toMatch(/Brazil market doesn't sell your picked return/);
    expect(mocks.checkSerpBooking).not.toHaveBeenCalled();
  });
});

describe("checkAllAlerts", () => {
  it("checks at most 3 alerts per click and skips ones checked in the last 6 hours", async () => {
    const user = "00000000-0000-4000-8000-0000000000d1";
    const store = new MemoryStore(emptyDb(), user);
    vi.mocked(getSession).mockResolvedValue({ user: { id: user, displayName: "D", demo: true }, store });
    vi.mocked(runSearch).mockResolvedValue({ deals: [makeDeal({ priceTotal: 90, currency: "EUR", dataKind: "sample" })], notices: [] } as never);
    const depart = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    const params = { origin: "LIS", destinations: ["BCN"], dateMode: "exact", departDate: depart, oneWay: true, adults: 1, cabin: "economy", currency: "EUR", directOnly: false } satisfies SearchInput;
    for (let i = 0; i < 5; i++) await store.createAlert(`a${i}`, params, 100);
    await store.recordAlertCheck((await store.listAlerts())[0].id, 95); // just checked

    const first = await checkAllAlerts();
    expect(runSearch).toHaveBeenCalledTimes(3);
    expect(first.ok).toMatch(/Checked 3 alerts, 3 new target hits\. Skipped 1 alert checked in the last 6 hours\. 1 more waiting/);
    const second = await checkAllAlerts();
    expect(runSearch).toHaveBeenCalledTimes(4);
    expect(second.ok).toMatch(/Checked 1 alert, 1 new target hit\. Skipped 4 alerts/);
    expect((await store.listNotifications()).every((n) => n.dataKind === "sample")).toBe(true);
  });
});

describe("final airline handoff", () => {
  const fare = { airline: true, seller: "Fixture Airline", fareBrand: "Standard", baggage: ["Carry-on"], terms: ["No refunds"], price: 500, handoffToken: "initial" };
  const quote = (options: typeof fare[]) => ({ options, expiresAt: new Date(Date.now() + 120_000).toISOString() });
  async function select() {
    const deal = makeDeal({ provider: "serpapi", dataKind: "live", returnDate: undefined });
    mocks.checkSerpBooking.mockResolvedValueOnce(quote([fare]));
    const state = await checkAirlineBooking({}, form(signed(deal)));
    const token = state.check!.options[0].handoffToken!;
    expect(token).not.toBe("initial");
    return token;
  }

  it("refetches after an accepted price change and releases only the newest token", async () => {
    const token = await select();
    mocks.checkSerpBooking.mockResolvedValueOnce(quote([{ ...fare, price: 540, handoffToken: "stale" }]));
    const change = await refreshCheckout(token);
    if (!("changed" in change)) throw new Error("Expected a new price");
    expect(change.changed).toBe(540);
    expect(change).not.toHaveProperty("handoff");
    mocks.checkSerpBooking.mockResolvedValueOnce(quote([{ ...fare, price: 540, handoffToken: "fresh" }]));
    expect(await refreshCheckout(change.selection)).toEqual({ handoff: "fresh" });
    expect(mocks.checkSerpBooking).toHaveBeenCalledTimes(3);
  });

  it.each([[], [fare, fare], [{ ...fare, terms: ["Refundable"] }], [{ ...fare, airline: false }]].map(options => ({ options })))(
    "blocks a withdrawn, ambiguous or changed fare %#", async ({ options }) => {
      const token = await select();
      mocks.checkSerpBooking.mockResolvedValueOnce(quote(options));
      expect(await refreshCheckout(token)).toHaveProperty("error");
    }
  );

  it("rejects invalid and expired selections before a provider call", async () => {
    const token = await select();
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.now() + 180_000);
      expect(await refreshCheckout(token)).toHaveProperty("error");
      expect(await refreshCheckout("invalid")).toHaveProperty("error");
      expect(mocks.checkSerpBooking).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it("shares the hourly cap with initial booking checks", async () => {
    const token = await select();
    mocks.checkSerpBooking.mockResolvedValue(quote([fare]));
    for (let i = 0; i < 19; i++) expect(await refreshCheckout(token)).toHaveProperty("handoff");
    expect(await refreshCheckout(token)).toHaveProperty("error");
    expect(mocks.checkSerpBooking).toHaveBeenCalledTimes(20);
  });
});
