import type { Deal, SearchInput } from "@/lib/types";
import { BudgetError, redactForLog, redactPath, stripCredentials, usageLedger, type RequestPurpose } from "@/lib/usage/ledger";

export type ProviderErrorKind = "timeout" | "rate_limited" | "auth" | "unavailable" | "bad_request";

export class ProviderError extends Error {
  constructor(
    public kind: ProviderErrorKind,
    message: string,
  ) {
    super(message);
  }
}

export interface FlightProvider {
  id: string;
  name: string;
  /** "live" = bookable supplier offers, "cached" = previously observed prices, "demo" = sample data. */
  kind: "live" | "cached" | "demo";
  supportsAnywhere: boolean;
  economyOnly: boolean;
  configured(): boolean;
  search(input: SearchInput, signal: AbortSignal): Promise<Deal[]>;
}

export function googleFlightsUrl(origin: string, destination: string, depart: string, ret?: string): string {
  const q = `Flights from ${origin} to ${destination} on ${depart}${ret ? ` returning ${ret}` : " one way"}`;
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}`;
}

const inflight = new Map<string, Promise<Response>>();

/** Booking checks re-price one chosen trip (SerpApi departure/booking tokens, a Duffel offer refresh) and may use the checkout reserve. */
export function purposeOf(u: URL): RequestPurpose {
  if (u.searchParams.has("booking_token") || u.searchParams.has("departure_token")) return "checkout";
  if (/^\/air\/offers\/off_/.test(u.pathname)) return "checkout";
  return "discovery";
}

/**
 * The only way providers call out. Enforces the provider's usage budget, records every request in
 * the usage ledger, and shares one fetch between identical concurrent bodiless GETs (each caller
 * gets its own clone of the response).
 */
export function providerFetch(url: string, init: RequestInit, providerName: string): Promise<Response> {
  const provider = providerName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const clean = stripCredentials(url);
  const parsed = new URL(url);
  const kind = `${provider}:${parsed.searchParams.get("engine") ?? redactPath(parsed.pathname)}`;
  const ledger = usageLedger();
  const log = (outcome: string, deduped: boolean) =>
    void ledger.record({ at: new Date().toISOString(), provider, kind, outcome, deduped, url: redactForLog(url) });

  // A body or a method other than GET could mean a different answer, so only plain GETs are shared.
  const key = !init.body && (init.method ?? "GET").toUpperCase() === "GET" ? `${provider} ${clean}` : undefined;
  const shared = key ? inflight.get(key) : undefined;
  if (shared)
    return shared.then(
      (res) => {
        log("ok", true);
        return res.clone();
      },
      (e) => {
        log(e instanceof ProviderError ? e.kind : "unavailable", true);
        throw e;
      },
    );

  const sent = (async () => {
    let release: () => void;
    try {
      release = await ledger.reserve(provider, new Date(), purposeOf(parsed));
    } catch (e) {
      if (!(e instanceof BudgetError)) {
        console.error("provider usage ledger unavailable", e);
        throw new ProviderError("unavailable", `${providerName} usage could not be checked, so it was not queried`);
      }
      log("budget", false);
      throw new ProviderError("rate_limited", `${providerName} ${e.message}, so it was not queried. Try again later.`);
    }
    try {
      const res = await mappedFetch(url, init, providerName);
      log("ok", false);
      return res;
    } catch (e) {
      log(e instanceof ProviderError ? e.kind : "unavailable", false);
      throw e;
    } finally {
      release();
    }
  })();
  if (!key) return sent;
  // shortcut: joiners share the first caller's abort signal; fine while identical requests come from identical searches.
  inflight.set(key, sent);
  const done = () => void inflight.delete(key);
  sent.then(done, done);
  return sent.then((res) => res.clone());
}

/** Maps fetch failures/HTTP statuses to user-meaningful provider errors. */
async function mappedFetch(url: string, init: RequestInit, providerName: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store" });
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError"))
      throw new ProviderError("timeout", `${providerName} took too long to respond`);
    throw new ProviderError("unavailable", `${providerName} could not be reached`);
  }
  if (res.ok) return res;
  if (res.status === 429) throw new ProviderError("rate_limited", `${providerName} rate limit reached, try again shortly`);
  if (res.status === 401 || res.status === 403) throw new ProviderError("auth", `${providerName} rejected the configured credentials`);
  if (res.status === 400 || res.status === 422) throw new ProviderError("bad_request", `${providerName} could not run this search`);
  throw new ProviderError("unavailable", `${providerName} is temporarily unavailable (HTTP ${res.status})`);
}
