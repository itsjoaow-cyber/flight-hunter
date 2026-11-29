import type { Deal, SearchInput } from "@/lib/types";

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

/** Maps fetch failures/HTTP statuses to user-meaningful provider errors. */
export async function providerFetch(url: string, init: RequestInit, providerName: string): Promise<Response> {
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
