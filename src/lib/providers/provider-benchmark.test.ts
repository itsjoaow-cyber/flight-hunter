import { expect, it } from "vitest";
import { usageLedger } from "@/lib/usage/ledger";
import type { SearchInput } from "@/lib/types";
import { REAL_PROVIDERS, runSearch } from "./index";

const selection = process.env.FARE_BENCHMARK_PROVIDERS;

it.skipIf(!selection)("benchmarks explicitly selected adapters", async () => {
  const ids = [...new Set(selection!.split(","))];
  const providers = ids.map(id => {
    const provider = REAL_PROVIDERS.find(p => p.id === id);
    if (!provider?.configured()) throw new Error(`Provider ${id} is unknown or disabled`);
    if (process.env.FARE_BENCHMARK_ALLOW_LIVE !== "1" &&
        !(id === "letsfg" && process.env.LETSFG_ENABLED === "sandbox") &&
        !(id === "duffel" && process.env.DUFFEL_ACCESS_TOKEN?.startsWith("duffel_test_")))
      throw new Error(`Provider ${id} needs explicit FARE_BENCHMARK_ALLOW_LIVE=1`);
    return provider;
  });
  // Live runs share the app's persisted request counts even when executed through Vitest.
  if (process.env.FARE_BENCHMARK_ALLOW_LIVE === "1") process.env.USAGE_DATA_DIR ||= ".data";
  const date = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const routes: SearchInput[] = [
    { origin: "JFK", destinations: ["LAX"], departDate: date(35), returnDate: date(39), oneWay: false },
    { origin: "EWR", destinations: ["LIS"], departDate: date(47), oneWay: true },
    { origin: "MIA", destinations: ["BOG"], departDate: date(62), returnDate: date(69), oneWay: false },
    { origin: "LHR", destinations: ["CDG"], departDate: date(35), oneWay: true },
  ].map(route => ({ ...route, dateMode: "exact", adults: 1, cabin: "economy", currency: "USD", directOnly: false }));
  const rows = [];
  for (const p of providers) {
    const calls = () => usageLedger().summary().find(row => row.provider === p.id)?.month ?? 0;
    for (const route of routes) {
      const start = performance.now();
      const before = calls();
      const result = await runSearch(route, [p]);
      const deals = result.deals.filter(d => d.currency === route.currency);
      const age = deals.flatMap(d => d.observedAt ? [Math.round((Date.now() - Date.parse(d.observedAt)) / 60_000)] : []);
      rows.push({
        provider: p.id, route: `${route.origin}-${route.destinations[0]} ${route.oneWay ? "OW" : "RT"}`,
        status: result.coverage[0].status, reason: result.coverage[0].reason, ms: Math.round(performance.now() - start),
        requests: calls() - before, offers: deals.length, otherCurrency: result.deals.length - deals.length,
        kind: [...new Set(deals.map(d => d.dataKind))].join(","),
        lowestPartyTotal: deals.length ? Math.min(...deals.map(d => d.priceTotal)) : null,
        knownAge: age.length, newestMinutes: age.length ? Math.min(...age) : null,
      });
    }
  }
  console.table(rows);
  expect(rows.filter(r => r.status === "failed")).toEqual([]);
  if (ids.includes("letsfg") && process.env.LETSFG_ENABLED === "sandbox")
    expect(rows.filter(r => r.provider === "letsfg").every(r => r.kind === "test" && r.offers > 0)).toBe(true);
}, 2_000_000);
