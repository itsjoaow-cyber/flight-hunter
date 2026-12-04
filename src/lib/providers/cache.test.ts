import { describe, expect, it, vi } from "vitest";
import type { Deal, SearchInput } from "@/lib/types";
import { runSearch } from "./index";
import { ProviderError, type FlightProvider } from "./types";

// Per-provider result cache in runSearch (issue #83). Each test uses its own dates so cache entries never collide.
const input: SearchInput = {
  origin: "LIS", destinations: ["BCN"], dateMode: "exact", departDate: "2027-06-01", returnDate: "2027-06-05", oneWay: false,
  adults: 1, cabin: "economy", currency: "EUR", directOnly: false,
};

const mk = (id: string, price: number, provider: string): Deal => ({
  id, provider, providerName: provider, dataKind: "live", priceEvidence: "current_quote", priceCoverage: "fare_only", origin: "LIS", destination: "BCN",
  departDate: "2027-06-01", returnDate: "2027-06-05", priceTotal: price, priceIsEstimate: false, currency: "EUR", adults: 1, cabin: "economy", stops: 0,
  fetchedAt: new Date().toISOString(), bookingUrl: "https://example.com", bookingLabel: "x",
});

const counted = (id: string, impl: () => Deal[] | Promise<Deal[]>) => {
  const search = vi.fn(async () => impl());
  const p: FlightProvider = { id, name: id, kind: "live", supportsAnywhere: false, economyOnly: false, configured: () => true, search };
  return { p, search };
};

const partial = (out: Awaited<ReturnType<typeof runSearch>>) => out.notices.some((n) => n.message.includes("partial"));

describe("per-provider search cache", () => {
  it("retries only the failed provider and reuses the one that succeeded", async () => {
    let down = true;
    const good = counted("good", () => [mk("g1", 120, "good")]);
    const flaky = counted("flaky", () => {
      if (down) throw new ProviderError("timeout", "flaky took too long to respond");
      return [mk("f1", 90, "flaky")];
    });
    const q = { ...input, departDate: "2027-06-10", returnDate: "2027-06-14" };

    const first = await runSearch(q, [good.p, flaky.p]);
    expect(first.deals.map((d) => d.id)).toEqual(["g1"]);
    expect(partial(first)).toBe(true);
    expect(first.coverage.find((c) => c.id === "flaky")?.status).toBe("failed");

    // Still down: the failed source is asked again, the good one is not.
    const second = await runSearch(q, [good.p, flaky.p]);
    expect(good.search).toHaveBeenCalledTimes(1);
    expect(flaky.search).toHaveBeenCalledTimes(2);
    expect(partial(second)).toBe(true);

    // Recovered: complete results, no partial notice, and the good source still wasn't re-called.
    down = false;
    const third = await runSearch(q, [good.p, flaky.p]);
    expect(good.search).toHaveBeenCalledTimes(1);
    expect(flaky.search).toHaveBeenCalledTimes(3);
    expect(third.deals.map((d) => d.id)).toEqual(["f1", "g1"]);
    expect(partial(third)).toBe(false);
    expect(third.coverage.every((c) => c.status === "searched")).toBe(true);

    // Now both are cached.
    await runSearch(q, [good.p, flaky.p]);
    expect(good.search).toHaveBeenCalledTimes(1);
    expect(flaky.search).toHaveBeenCalledTimes(3);
  });

  it("treats an unexpected (non-provider) error as a failure that is retried, not cached", async () => {
    let broken = true;
    const odd = counted("odd", () => {
      if (broken) throw new TypeError("boom");
      return [mk("o1", 100, "odd")];
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const q = { ...input, departDate: "2027-06-11", returnDate: "2027-06-15" };
    const first = await runSearch(q, [odd.p]);
    expect(first.coverage[0]).toMatchObject({ status: "failed", reason: "odd failed unexpectedly" });
    broken = false;
    const second = await runSearch(q, [odd.p]);
    expect(odd.search).toHaveBeenCalledTimes(2);
    expect(second.deals.map((d) => d.id)).toEqual(["o1"]);
    spy.mockRestore();
  });

  it("shares a provider's cached result across searches that use different provider sets", async () => {
    const a = counted("sa", () => [mk("a1", 100, "sa")]);
    const b = counted("sb", () => [mk("b1", 110, "sb")]);
    const q = { ...input, departDate: "2027-06-12", returnDate: "2027-06-16" };
    await runSearch(q, [a.p]);
    const both = await runSearch(q, [a.p, b.p]);
    expect(a.search).toHaveBeenCalledTimes(1);
    expect(b.search).toHaveBeenCalledTimes(1);
    expect(both.deals.map((d) => d.id)).toEqual(["a1", "b1"]);
  });

  it("shares one in-flight call per provider between concurrent searches, even when one fails", async () => {
    let release!: (d: Deal[]) => void;
    const slow = counted("slow", () => new Promise<Deal[]>((r) => (release = r)));
    const bad = counted("bad", () => {
      throw new ProviderError("unavailable", "bad is temporarily unavailable");
    });
    const q = { ...input, departDate: "2027-06-13", returnDate: "2027-06-17" };
    const pair = Promise.all([runSearch(q, [slow.p, bad.p]), runSearch({ ...q }, [slow.p, bad.p])]);
    await Promise.resolve();
    await Promise.resolve();
    release([mk("s1", 100, "slow")]);
    const [one, two] = await pair;
    expect(slow.search).toHaveBeenCalledTimes(1);
    expect(bad.search).toHaveBeenCalledTimes(1);
    for (const out of [one, two]) {
      expect(out.deals.map((d) => d.id)).toEqual(["s1"]);
      expect(out.coverage.find((c) => c.id === "bad")?.status).toBe("failed");
    }
  });

  it("expires a cached provider result after five minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const a = counted("ttl", () => [mk("t1", 100, "ttl")]);
      const q = { ...input, departDate: "2027-06-14", returnDate: "2027-06-18" };
      await runSearch(q, [a.p]);
      vi.setSystemTime(Date.now() + 4 * 60_000);
      await runSearch(q, [a.p]);
      expect(a.search).toHaveBeenCalledTimes(1);
      vi.setSystemTime(Date.now() + 61_000);
      await runSearch(q, [a.p]);
      expect(a.search).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
