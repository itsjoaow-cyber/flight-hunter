import { afterEach, describe, expect, it, vi } from "vitest";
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

afterEach(() => vi.useRealTimers());

describe("per-provider search cache", () => {
  it("retries only the failed provider and reuses the one that succeeded", async () => {
    let down = true;
    const good = counted("good", () => [mk("g1", 120, "good")]);
    const flaky = counted("flaky", () => {
      if (down) throw new ProviderError("timeout", "flaky took too long to respond");
      return [mk("f1", 90, "flaky")];
    });
    const q = { ...input, departDate: "2027-06-10", returnDate: "2027-06-14" };
    vi.useFakeTimers({ toFake: ["Date"] });

    const first = await runSearch(q, [good.p, flaky.p]);
    expect(first.deals.map((d) => d.id)).toEqual(["g1"]);
    expect(partial(first)).toBe(true);
    expect(first.coverage.find((c) => c.id === "flaky")?.status).toBe("failed");

    // Within the 15 s backoff the failed source is not called again.
    expect(partial(await runSearch(q, [good.p, flaky.p]))).toBe(true);
    expect(flaky.search).toHaveBeenCalledTimes(1);

    // After the backoff, still down: the failed source is asked again, the good one is not.
    vi.setSystemTime(Date.now() + 15_001);
    const second = await runSearch(q, [good.p, flaky.p]);
    expect(good.search).toHaveBeenCalledTimes(1);
    expect(flaky.search).toHaveBeenCalledTimes(2);
    expect(partial(second)).toBe(true);

    // Recovered (after the doubled 30 s backoff): complete results, no partial notice, and the good source still wasn't re-called.
    down = false;
    vi.setSystemTime(Date.now() + 30_001);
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
    vi.useFakeTimers({ toFake: ["Date"] });
    const first = await runSearch(q, [odd.p]);
    expect(first.coverage[0]).toMatchObject({ status: "failed", reason: "odd failed unexpectedly" });
    broken = false;
    vi.setSystemTime(Date.now() + 15_001);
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

describe("provider backoff after transient failures", () => {
  const down = (id: string, kind: "timeout" | "rate_limited" = "timeout") =>
    counted(id, () => {
      throw new ProviderError(kind, `${id} failed`);
    });
  const day = (n: number) => ({ ...input, departDate: `2027-07-${String(n).padStart(2, "0")}`, returnDate: `2027-07-${String(n + 4).padStart(2, "0")}` });

  it("bounds calls to a down provider: 15 s backoff doubling to a 5 minute cap, across different searches", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const p = down("outage");
    await runSearch(day(1), [p.p]);
    // A burst of different searches during the backoff spends no calls, and says why.
    for (let i = 2; i < 12; i++) {
      const out = await runSearch(day(i), [p.p]);
      expect(out.coverage[0]).toMatchObject({ status: "failed" });
      expect(out.coverage[0].reason).toMatch(/not queried again yet/);
    }
    expect(p.search).toHaveBeenCalledTimes(1);
    const waits = [15_000, 30_000, 60_000, 120_000, 240_000, 300_000, 300_000];
    for (const [i, w] of waits.entries()) {
      vi.setSystemTime(Date.now() + w - 1);
      await runSearch(day(1), [p.p]);
      expect(p.search).toHaveBeenCalledTimes(i + 1);
      vi.setSystemTime(Date.now() + 2);
      await runSearch(day(1), [p.p]);
      expect(p.search).toHaveBeenCalledTimes(i + 2);
    }
  });

  it("lets one search probe after the backoff while concurrent searches keep skipping", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    let release: ((d: Deal[]) => void) | undefined;
    let fail = true;
    const p = counted("probe", () => {
      if (fail) throw new ProviderError("unavailable", "probe is down");
      if (release) return [mk("p2", 100, "probe")];
      return new Promise<Deal[]>((r) => (release = r));
    });
    await runSearch(day(13), [p.p]);
    vi.setSystemTime(Date.now() + 15_001);
    fail = false;
    const probe = runSearch(day(13), [p.p]);
    for (let i = 0; i < 50 && !release; i++) await Promise.resolve();
    expect(release).toBeDefined();
    const other = await runSearch(day(14), [p.p]);
    expect(other.coverage[0].status).toBe("failed");
    expect(p.search).toHaveBeenCalledTimes(2);
    release!([mk("p1", 100, "probe")]);
    expect((await probe).deals.map((d) => d.id)).toEqual(["p1"]);
    // Recovered: the backoff is cleared and other searches call it again.
    await runSearch(day(14), [p.p]);
    expect(p.search).toHaveBeenCalledTimes(3);
  });

  it("starts the backoff again from 15 s after a recovery", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    let fail = true;
    const p = counted("reset", () => {
      if (fail) throw new ProviderError("timeout", "reset timed out");
      return [mk("r1", 100, "reset")];
    });
    await runSearch(day(15), [p.p]); // fail 1 → 15 s
    vi.setSystemTime(Date.now() + 15_001);
    await runSearch(day(15), [p.p]); // fail 2 → 30 s
    vi.setSystemTime(Date.now() + 30_001);
    fail = false;
    await runSearch(day(15), [p.p]); // success clears
    fail = true;
    await runSearch(day(16), [p.p]); // fail 1 again → 15 s, not 60 s
    vi.setSystemTime(Date.now() + 15_001);
    await runSearch(day(17), [p.p]);
    expect(p.search).toHaveBeenCalledTimes(5);
  });

  it("does not back off on budget or quota refusals, which spend no provider call", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const p = down("budget", "rate_limited");
    const first = await runSearch(day(18), [p.p]);
    expect(first.coverage[0].reason).toBe("budget failed");
    const second = await runSearch(day(18), [p.p]);
    expect(second.coverage[0].reason).toBe("budget failed");
    expect(p.search).toHaveBeenCalledTimes(2);
  });

  it("keeps a successful provider cached while another is backing off", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const ok = counted("steady", () => [mk("s1", 100, "steady")]);
    const bad = down("shaky");
    await runSearch(day(19), [ok.p, bad.p]);
    const again = await runSearch(day(19), [ok.p, bad.p]);
    expect(ok.search).toHaveBeenCalledTimes(1);
    expect(bad.search).toHaveBeenCalledTimes(1);
    expect(again.deals.map((d) => d.id)).toEqual(["s1"]);
  });
});
