import "server-only";
import { airports } from "@/lib/airports/server";
import { groupComparable } from "@/lib/deals/compare";
import { annotateNotable } from "@/lib/deals/notable";
import { recordObservation } from "@/lib/observations";
import type { DataKind, Deal, SearchInput } from "@/lib/types";
import { demoProvider } from "./demo";
import { duffelProvider } from "./duffel";
import { serpapiProvider } from "./serpapi";
import { ignavProvider, letsfgProvider } from "./public-fares";
import { providerHealth, searchProvider } from "./search-provider";
import { travelpayoutsProvider } from "./travelpayouts";
import { ProviderError, type FlightProvider } from "./types";

export const REAL_PROVIDERS: FlightProvider[] = [ignavProvider, letsfgProvider, serpapiProvider, duffelProvider, travelpayoutsProvider];
const MAX_RESULTS = 80;
const FALLBACK_SKIPPED = "public fare sources returned matching results";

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

function airportSelection(input: SearchInput) {
  const from = new Set(airports.area(input.origin));
  const to = input.destinations[0] === "ANY" ? null : new Set(input.destinations.flatMap(d => airports.area(d)));
  return (d: Deal) => {
    const legs: [string, Set<string> | null][] = [[d.origin, from], [d.destination, to]];
    if (d.returnDate) legs.push([d.returnOrigin ?? d.destination, to], [d.returnDestination ?? d.origin, from]);
    return legs.filter(([code, ok]) => ok && !ok.has(code)).map(([code]) => code);
  };
}

/** Consolidate identical itinerary/price observations while preserving both sources and distinct fares. */
function mergeMatchingSearchPrices(deals: Deal[]): Deal[] {
  const groups = new Map<string, Deal[]>();
  for (const d of deals) {
    const key = d.searchOnly && d.searchItineraryKey && !d.priceIsEstimate
      ? JSON.stringify([d.searchItineraryKey, d.dataKind, d.priceTotal]) : d.id;
    const group = groups.get(key) ?? [];
    group.push(d);
    groups.set(key, group);
  }
  return [...groups.values()].flatMap(group => {
    if (group.length < 2 || new Set(group.map(d => d.provider)).size !== group.length) return group;
    const [first, ...others] = group.sort((a, b) =>
      Date.parse(b.observedAt ?? "1970-01-01") - Date.parse(a.observedAt ?? "1970-01-01"));
    return [{
      ...first,
      matchingSources: others.map(({ provider, providerName, fetchedAt, observedAt }) => ({ provider, providerName, fetchedAt, observedAt })),
    }];
  });
}

async function fetchDeals(input: SearchInput, providers: FlightProvider[], outside: (deal: Deal) => string[]): Promise<Fetched> {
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
    const unsupported = p.unsupported?.(input);
    if (unsupported) {
      skipped.set(p.id, unsupported);
      notices.push({ provider: p.name, level: "info", message: `${p.name} ${unsupported}.` });
      return false;
    }
    return true;
  });
  if (!runnable.length)
    notices.push({ provider: "NIP Hunter", level: "warning", message: "No configured provider supports this combination. Try specific destinations or economy." });

  const byProvider = new Map<string, Deal[]>();
  const search = async (p: FlightProvider) => {
    try {
      byProvider.set(p.id, await searchProvider(p, input));
    } catch (error) {
      const msg = error instanceof ProviderError ? error.message : `${p.name} failed unexpectedly`;
      if (error instanceof ProviderError && error.kind === "circuit_open") skipped.set(p.id, msg);
      else failed.set(p.id, msg);
      notices.push({ provider: p.name, level: "warning", message: msg });
    }
  };
  const fallback = !input.compareMarket && process.env.SERPAPI_SEARCH_MODE !== "parallel" &&
    runnable.some(p => p.primaryPublicFare) ? runnable.find(p => p.id === "serpapi") : undefined;
  const primaries = new Set(runnable.filter(p => p.primaryPublicFare).map(p => p.id));
  const primaryResult = (d: Deal) => primaries.has(d.provider) && d.dataKind !== "test" &&
    d.currency === input.currency && (!input.directOnly || d.stops === 0) && outside(d).length === 0 &&
    (d.provider !== "ignav" || !!d.observedAt && Date.now() - Date.parse(d.observedAt) <= 30 * 60_000);
  await Promise.all(runnable.filter(p => p !== fallback).map(search));
  if (fallback) {
    if ([...byProvider.values()].some(deals => deals.some(primaryResult))) skipped.set(fallback.id, FALLBACK_SKIPPED);
    else await search(fallback);
  }
  const deals = runnable.flatMap(p => byProvider.get(p.id) ?? []);
  if (failed.size && deals.length)
    notices.push({ provider: "NIP Hunter", level: "warning", message: "Showing partial results: at least one provider did not respond." });

  // Same offer can come back from overlapping requests.
  return { deals: [...new Map(deals.map((d) => [d.id, d])).values()], notices,
    runnable: runnable.filter(p => !skipped.has(p.id)), skipped, failed };
}

export async function runSearch(input: SearchInput, all: FlightProvider[] = REAL_PROVIDERS): Promise<SearchOutcome> {
  const { providers, demo } = activeProviders(all);
  const outsideSelection = airportSelection(input);
  const fetched = await fetchDeals(input, providers, outsideSelection);
  const { runnable, skipped, failed } = fetched;
  const notices = [...fetched.notices];
  let deals = fetched.deals;

  // Keep only fares that use the airports the user picked. Providers may widen a code
  // (Duffel treats LAX as a city incl. ONT/VNY); we never let one airport stand in for another.
  const before = deals.length;
  const outside = new Set<string>();
  deals = deals.filter((d) => {
    const bad = outsideSelection(d);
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
  if (all === REAL_PROVIDERS && !failed.size && [...skipped.values()].every(reason => reason === FALLBACK_SKIPPED))
    recordObservation(input, deals, demo);
  if (input.maxPrice != null) {
    const other = deals.filter((d) => d.currency !== input.currency).length;
    deals = deals.filter((d) => d.currency !== input.currency || d.priceTotal <= input.maxPrice!);
    if (other)
      notices.push({ provider: "NIP Hunter", level: "info", message: `${other} fares are priced in another currency and weren't filtered by your ${input.currency} budget (we don't convert prices).` });
  }
  const ranked = groupComparable(annotateNotable(mergeMatchingSearchPrices(deals)).map((deal) => ({ deal })), (a, b) => a.priceTotal - b.priceTotal);
  deals = ranked.flatMap((group) => group.items.map(({ deal }) => deal));
  if (deals.length > MAX_RESULTS) {
    notices.push({ provider: "NIP Hunter", level: "info", message: `Showing ${MAX_RESULTS} of ${deals.length} matching fares.` });
    deals = deals.slice(0, MAX_RESULTS);
  }

  const coverage: SourceCoverage[] = providers.map(({ id, name, kind }) => {
    const mine = deals.filter((d) => d.provider === id || d.matchingSources?.some(s => s.provider === id));
    const results: SourceCoverage["results"] = {};
    for (const d of mine) results[d.dataKind] = (results[d.dataKind] ?? 0) + 1;
    const carriers = [...new Set(mine.filter((d) => d.dataKind === "live" && d.carrier?.trim()).map((d) => d.carrier!.trim()))].sort();
    const status = skipped.has(id) ? "skipped" : failed.has(id) ? "failed" : "searched";
    return { id, name, kind, status, reason: skipped.get(id) ?? failed.get(id), results, carriers };
  });

  return { deals, notices, providers: runnable.map(({ id, name, kind }) => ({ id, name, kind })), coverage, demo };
}

export function providerStatus() {
  return REAL_PROVIDERS.map((p) => ({ id: p.id, name: p.name, kind: p.kind, configured: p.configured(), health: providerHealth(p.id) }));
}
