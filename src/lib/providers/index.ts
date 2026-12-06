import "server-only";
import { airports } from "@/lib/airports/server";
import { groupComparable, isCurrentQuote } from "@/lib/deals/compare";
import { annotateNotable } from "@/lib/deals/notable";
import { recordObservation } from "@/lib/observations";
import type { DataKind, Deal, SearchInput } from "@/lib/types";
import { demoProvider } from "./demo";
import { duffelProvider } from "./duffel";
import { serpapiProvider } from "./serpapi";
import { travelpayoutsProvider } from "./travelpayouts";
import { ProviderError, type FlightProvider } from "./types";

export const REAL_PROVIDERS: FlightProvider[] = [serpapiProvider, duffelProvider, travelpayoutsProvider];
export const PROVIDER_TIMEOUT_MS = 15_000;
const CACHE_TTL_MS = 5 * 60_000;
const MAX_RESULTS = 80;

export interface Notice {
  provider: string;
  level: "info" | "warning" | "error";
  message: string;
}

/**
 * What happened to each configured source in this search. `carriers` lists only airlines named on
 * matching *live* results; it is not a list of every airline the source checked (none of our
 * providers report that).
 */
export interface SourceCoverage {
  id: string;
  name: string;
  kind: FlightProvider["kind"];
  status: "searched" | "failed" | "skipped";
  reason?: string;
  /** Matching results shown, by data kind (so sandbox/sample never read as live). */
  results: Partial<Record<DataKind, number>>;
  /** Results whose displayed amount is not a provider-confirmed current quote. */
  unverifiedPrices?: number;
  carriers: string[];
}

export interface SearchOutcome {
  deals: Deal[];
  notices: Notice[];
  providers: { id: string; name: string; kind: FlightProvider["kind"] }[];
  coverage: SourceCoverage[];
  demo: boolean;
}

export function activeProviders(all: FlightProvider[] = REAL_PROVIDERS): { providers: FlightProvider[]; demo: boolean } {
  const real = all.filter((p) => p.configured());
  return real.length ? { providers: real, demo: false } : { providers: [demoProvider], demo: true };
}

interface Fetched {
  deals: Deal[];
  notices: Notice[];
  runnable: FlightProvider[];
  skipped: Map<string, string>;
  failed: Map<string, string>;
}

// shortcut: per-process cache, so each server instance caches separately; move to a shared KV if traffic grows.
// Cached per provider, not per provider set: when one source fails and another succeeds, the next
// search reuses the good result and retries only the failed source (after a short backoff, below),
// instead of replaying the partial failure for the whole TTL. Failures are never cached. Holds the in-flight promise so concurrent
// identical searches share one call per provider.
const g = globalThis as unknown as { __fhProviderCache?: Map<string, { at: number; value: Promise<Deal[]> }> };
const cache = (g.__fhProviderCache ??= new Map());

/** Only fields providers actually receive; maxPrice/compareMarket/region are applied (or used) outside the fetch. Key order doesn't matter. */
function fetchKey(input: SearchInput, provider: FlightProvider): string {
  const sent = { ...input, maxPrice: undefined, compareMarket: undefined, region: undefined };
  return JSON.stringify([sent, provider.id], Object.keys(sent).sort());
}

/**
 * Bounded backoff after transient failures (timeout, outage, auth, unexpected error), per provider: retrying a
 * down source on every search would spend its small daily budget on calls that fail. After a failure the
 * provider is skipped for 15 s, doubling per consecutive failure up to 5 min; then one search probes it while
 * others keep skipping, and a success clears the backoff. Budget/quota refusals ("rate_limited") happen before
 * any paid call and bad requests are query-specific, so neither starts a backoff.
 */
const COOLDOWN_BASE_MS = 15_000;
const COOLDOWN_MAX_MS = 5 * 60_000;
type Health = { failures: number; until: number; probing: boolean };
const healthG = globalThis as unknown as { __fhProviderHealth?: Map<string, Health> };
const health = (healthG.__fhProviderHealth ??= new Map());

const startsCooldown = (e: unknown) => !(e instanceof ProviderError) || e.kind === "timeout" || e.kind === "unavailable" || e.kind === "auth";

function cachedProviderSearch(input: SearchInput, provider: FlightProvider): Promise<Deal[]> {
  const key = fetchKey(input, provider);
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && now - hit.at < CACHE_TTL_MS) return hit.value;
  const h = health.get(provider.id);
  if (h && (now < h.until || h.probing))
    return Promise.reject(new ProviderError("unavailable", `${provider.name} failed moments ago, so it was not queried again yet. It will be retried shortly.`));
  if (h) h.probing = true;
  for (const [k, v] of cache) if (now - v.at >= CACHE_TTL_MS) cache.delete(k); // keeps the map from growing forever
  // Promise.resolve().then also turns a synchronous throw into a rejection.
  const entry = { at: now, value: Promise.resolve().then(() => provider.search(input, AbortSignal.timeout(PROVIDER_TIMEOUT_MS))) };
  cache.set(key, entry);
  entry.value.then(
    () => void health.delete(provider.id),
    (e) => {
      if (cache.get(key) === entry) cache.delete(key); // failures are never cached
      const cur = health.get(provider.id);
      if (!startsCooldown(e)) {
        if (cur) cur.probing = false;
        return;
      }
      const failures = (cur?.failures ?? 0) + 1;
      health.set(provider.id, { failures, until: Date.now() + Math.min(COOLDOWN_BASE_MS * 2 ** (failures - 1), COOLDOWN_MAX_MS), probing: false });
    },
  );
  return entry.value;
}

async function fetchDeals(input: SearchInput, providers: FlightProvider[]): Promise<Fetched> {
  const notices: Notice[] = [];
  const skipped = new Map<string, string>();
  const failed = new Map<string, string>();
  const runnable = providers.filter((p) => {
    if (input.destinations[0] === "ANY" && !p.supportsAnywhere) {
      skipped.set(p.id, "needs specific destinations");
      notices.push({ provider: p.name, level: "info", message: `${p.name} needs specific destinations, so it was skipped for an "anywhere" search.` });
      return false;
    }
    if (input.cabin !== "economy" && p.economyOnly) {
      skipped.set(p.id, `economy prices only, not ${input.cabin.replace("_", " ")}`);
      notices.push({ provider: p.name, level: "info", message: `${p.name} only has economy prices, so it was skipped for ${input.cabin.replace("_", " ")}.` });
      return false;
    }
    return true;
  });
  if (!runnable.length)
    notices.push({ provider: "NIP Hunter", level: "warning", message: "No configured provider supports this combination. Try specific destinations or economy." });

  const settled = await Promise.allSettled(runnable.map((p) => cachedProviderSearch(input, p)));
  const deals: Deal[] = [];
  settled.forEach((r, i) => {
    const p = runnable[i];
    if (r.status === "fulfilled") deals.push(...r.value);
    else {
      const msg = r.reason instanceof ProviderError ? r.reason.message : `${p.name} failed unexpectedly`;
      if (!(r.reason instanceof ProviderError)) console.error(`[provider:${p.id}]`, r.reason);
      failed.set(p.id, msg);
      notices.push({ provider: p.name, level: "error", message: msg });
    }
  });
  if (failed.size && deals.length)
    notices.push({ provider: "NIP Hunter", level: "warning", message: "Showing partial results: at least one provider did not respond." });

  // Same offer can come back from overlapping requests.
  return { deals: [...new Map(deals.map((d) => [d.id, d])).values()], notices, runnable, skipped, failed };
}

export async function runSearch(input: SearchInput, all: FlightProvider[] = REAL_PROVIDERS): Promise<SearchOutcome> {
  const { providers, demo } = activeProviders(all);
  const fetched = await fetchDeals(input, providers);
  const { runnable, skipped, failed } = fetched;
  const notices = [...fetched.notices];
  let deals = fetched.deals;

  // Keep only fares that use the airports the user picked. Providers may widen a code
  // (Duffel treats LAX as a city incl. ONT/VNY); we never let one airport stand in for another.
  const fromOk = new Set(airports.area(input.origin));
  const toOk = input.destinations[0] === "ANY" ? null : new Set(input.destinations.flatMap((d) => airports.area(d)));
  const before = deals.length;
  const outside = new Set<string>();
  deals = deals.filter((d) => {
    const backFrom = d.returnOrigin ?? d.destination;
    const backTo = d.returnDestination ?? d.origin;
    const legs: [string, Set<string> | null][] = [
      [d.origin, fromOk],
      [d.destination, toOk],
    ];
    if (d.returnDate) legs.push([backFrom, toOk], [backTo, fromOk]);
    const bad = legs.filter(([code, ok]) => ok !== null && !ok.has(code)).map(([code]) => code);
    for (const code of bad) outside.add(code);
    return bad.length === 0;
  });
  if (deals.length < before)
    notices.push({
      provider: "NIP Hunter",
      level: "info",
      message: `Hid ${before - deals.length} fare${before - deals.length === 1 ? "" : "s"} that use${before - deals.length === 1 ? "s" : ""} airports outside your selection (${[...outside].sort().join(", ")}). Providers sometimes include nearby airports.`,
    });

  if (input.directOnly) deals = deals.filter((d) => d.stops === 0);
  // Only complete searches with every configured source, so two observations always cover the same sources.
  if (all === REAL_PROVIDERS && !failed.size && !skipped.size) recordObservation(input, deals, demo, runnable.map((p) => p.id));
  if (input.maxPrice != null) {
    const other = deals.filter((d) => d.currency !== input.currency).length;
    deals = deals.filter((d) => d.currency !== input.currency || d.priceTotal <= input.maxPrice!);
    if (other)
      notices.push({ provider: "NIP Hunter", level: "info", message: `${other} fares are priced in another currency and weren't filtered by your ${input.currency} budget (we don't convert prices).` });
  }
  const ranked = groupComparable(annotateNotable(deals).map((deal) => ({ deal })), (a, b) => a.priceTotal - b.priceTotal);
  deals = ranked.flatMap((group) => group.items.map(({ deal }) => deal));
  if (deals.length > MAX_RESULTS) {
    notices.push({ provider: "NIP Hunter", level: "info", message: `Showing ${MAX_RESULTS} of ${deals.length} matching fares.` });
    deals = deals.slice(0, MAX_RESULTS);
  }

  const coverage: SourceCoverage[] = providers.map(({ id, name, kind }) => {
    const mine = deals.filter((d) => d.provider === id);
    const results: SourceCoverage["results"] = {};
    for (const d of mine) results[d.dataKind] = (results[d.dataKind] ?? 0) + 1;
    const unverifiedPrices = mine.filter((d) => !isCurrentQuote(d)).length;
    const carriers = [...new Set(mine.filter((d) => d.dataKind === "live" && d.carrier?.trim()).map((d) => d.carrier!.trim()))].sort();
    const status = skipped.has(id) ? "skipped" : failed.has(id) ? "failed" : "searched";
    return { id, name, kind, status, reason: skipped.get(id) ?? failed.get(id), results, unverifiedPrices, carriers };
  });

  return { deals, notices, providers: runnable.map(({ id, name, kind }) => ({ id, name, kind })), coverage, demo };
}

export function providerStatus() {
  return REAL_PROVIDERS.map((p) => ({ id: p.id, name: p.name, kind: p.kind, configured: p.configured() }));
}
