import "server-only";
import { airports } from "@/lib/airports/server";
import { annotateNotable } from "@/lib/deals/notable";
import type { Deal, SearchInput } from "@/lib/types";
import { demoProvider } from "./demo";
import { duffelProvider } from "./duffel";
import { travelpayoutsProvider } from "./travelpayouts";
import { ProviderError, type FlightProvider } from "./types";

export const REAL_PROVIDERS: FlightProvider[] = [duffelProvider, travelpayoutsProvider];
export const PROVIDER_TIMEOUT_MS = 15_000;
const CACHE_TTL_MS = 5 * 60_000;
const MAX_RESULTS = 80;

export interface Notice {
  provider: string;
  level: "info" | "warning" | "error";
  message: string;
}

export interface SearchOutcome {
  deals: Deal[];
  notices: Notice[];
  providers: { id: string; name: string; kind: FlightProvider["kind"] }[];
  demo: boolean;
}

export function activeProviders(all: FlightProvider[] = REAL_PROVIDERS): { providers: FlightProvider[]; demo: boolean } {
  const real = all.filter((p) => p.configured());
  return real.length ? { providers: real, demo: false } : { providers: [demoProvider], demo: true };
}

// shortcut: per-process cache, so each server instance caches separately; move to a shared KV if traffic grows.
const g = globalThis as unknown as { __fhCache?: Map<string, { at: number; value: SearchOutcome }> };
const cache = (g.__fhCache ??= new Map());

export async function runSearch(input: SearchInput, all: FlightProvider[] = REAL_PROVIDERS): Promise<SearchOutcome> {
  const { providers, demo } = activeProviders(all);
  const key = JSON.stringify([input, providers.map((p) => p.id)]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const notices: Notice[] = [];
  const runnable = providers.filter((p) => {
    if (input.destinations[0] === "ANY" && !p.supportsAnywhere) {
      notices.push({ provider: p.name, level: "info", message: `${p.name} needs specific destinations, so it was skipped for an "anywhere" search.` });
      return false;
    }
    if (input.cabin !== "economy" && p.economyOnly) {
      notices.push({ provider: p.name, level: "info", message: `${p.name} only has economy prices, so it was skipped for ${input.cabin.replace("_", " ")}.` });
      return false;
    }
    return true;
  });
  if (!runnable.length)
    notices.push({ provider: "Flight Hunter", level: "warning", message: "No configured provider supports this combination. Try specific destinations or economy." });

  const settled = await Promise.allSettled(runnable.map((p) => p.search(input, AbortSignal.timeout(PROVIDER_TIMEOUT_MS))));
  let deals: Deal[] = [];
  settled.forEach((r, i) => {
    const p = runnable[i];
    if (r.status === "fulfilled") deals.push(...r.value);
    else {
      const msg = r.reason instanceof ProviderError ? r.reason.message : `${p.name} failed unexpectedly`;
      if (!(r.reason instanceof ProviderError)) console.error(`[provider:${p.id}]`, r.reason);
      notices.push({ provider: p.name, level: "error", message: msg });
    }
  });
  if (settled.some((r) => r.status === "rejected") && deals.length)
    notices.push({ provider: "Flight Hunter", level: "warning", message: "Showing partial results: at least one provider did not respond." });

  // Same offer can come back from overlapping requests.
  deals = [...new Map(deals.map((d) => [d.id, d])).values()];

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
      provider: "Flight Hunter",
      level: "info",
      message: `Hid ${before - deals.length} fare${before - deals.length === 1 ? "" : "s"} that use${before - deals.length === 1 ? "s" : ""} airports outside your selection (${[...outside].sort().join(", ")}). Providers sometimes include nearby airports.`,
    });

  if (input.directOnly) deals = deals.filter((d) => d.stops === 0);
  if (input.maxPrice != null) {
    const other = deals.filter((d) => d.currency !== input.currency).length;
    deals = deals.filter((d) => d.currency !== input.currency || d.priceTotal <= input.maxPrice!);
    if (other)
      notices.push({ provider: "Flight Hunter", level: "info", message: `${other} fares are priced in another currency and weren't filtered by your ${input.currency} budget (we don't convert prices).` });
  }
  deals = annotateNotable(deals)
    .sort((a, b) => a.priceTotal - b.priceTotal)
    .slice(0, MAX_RESULTS);

  const value: SearchOutcome = { deals, notices, providers: runnable.map(({ id, name, kind }) => ({ id, name, kind })), demo };
  // Don't cache total failures, so a retry actually retries.
  if (deals.length || !settled.some((r) => r.status === "rejected")) cache.set(key, { at: Date.now(), value });
  return value;
}

export function providerStatus() {
  return REAL_PROVIDERS.map((p) => ({ id: p.id, name: p.name, kind: p.kind, configured: p.configured() }));
}
