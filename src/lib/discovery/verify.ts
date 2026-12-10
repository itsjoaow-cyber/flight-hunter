import type { Candidate, GoogleInsights, LiveFare, VerifyOutcome } from "./model";

/** A live price within 10% above the cached one still counts as the same deal; more means the cached price is stale. */
export const VERIFY_TOLERANCE = 0.1;

/**
 * Parameters for the one SerpApi Google Flights request that rechecks a candidate: exact dates, round trip, 1 adult,
 * economy, nonstop. Never a departure_token or booking_token (providerFetch refuses those for background calls).
 */
export function serpParams(c: Candidate): Record<string, string> {
  const s = c.snapshot;
  return {
    engine: "google_flights",
    departure_id: s.origin,
    arrival_id: s.destination,
    outbound_date: s.departDate,
    return_date: s.returnDate,
    type: "1",
    adults: "1",
    currency: s.currency,
    gl: s.market,
    travel_class: "1",
    stops: "1",
  };
}

interface SerpLeg {
  departure_airport?: { id?: unknown };
  arrival_airport?: { id?: unknown };
  travel_class?: unknown;
}
interface SerpItin {
  flights?: SerpLeg[];
  price?: unknown;
}
interface SerpBody {
  best_flights?: SerpItin[];
  other_flights?: SerpItin[];
  search_parameters?: { currency?: unknown; adults?: unknown };
  price_insights?: { price_level?: unknown; typical_price_range?: unknown };
}

/** Google's price insights from the same response, when present. Tolerant: anything malformed is left out. */
export function parseInsights(body: unknown): GoogleInsights | undefined {
  const p = (body as SerpBody | null)?.price_insights;
  if (!p || typeof p !== "object") return undefined;
  const level = p.price_level === "low" || p.price_level === "typical" || p.price_level === "high" ? p.price_level : undefined;
  const range = Array.isArray(p.typical_price_range) ? p.typical_price_range : [];
  const [lo, hi] = range;
  const ok = typeof lo === "number" && typeof hi === "number" && lo > 0 && hi >= lo;
  if (!level && !ok) return undefined;
  return { level, typicalLow: ok ? lo : undefined, typicalHigh: ok ? hi : undefined };
}

/**
 * The cheapest nonstop outbound between exactly the candidate's airports, in economy, for the requested party and
 * currency. Its price is Google's cheapest round-trip pairing for that outbound, so it is always an estimate ("from").
 */
export function matchLive(body: unknown, c: Candidate, checkedAt: string): LiveFare | null {
  const b = (body ?? {}) as SerpBody;
  const s = c.snapshot;
  if (b.search_parameters?.currency !== s.currency || String(b.search_parameters?.adults) !== "1") return null;
  let best: number | null = null;
  for (const it of [...(b.best_flights ?? []), ...(b.other_flights ?? [])]) {
    const legs = it.flights ?? [];
    if (legs.length !== 1 || typeof it.price !== "number" || !(it.price > 0)) continue;
    const [leg] = legs;
    if (leg.departure_airport?.id !== s.origin || leg.arrival_airport?.id !== s.destination) continue;
    const cls = typeof leg.travel_class === "string" ? leg.travel_class.trim().toLowerCase() : "";
    if (cls && cls !== "economy") continue;
    if (best === null || it.price < best) best = it.price;
  }
  if (best === null) return null;
  return { price: best, isEstimate: true, checkedAt, priceCoverage: "fare_only", insights: parseInsights(body) };
}

export function verifyOutcome(c: Candidate, live: LiveFare | null): VerifyOutcome {
  if (!live) return { kind: "not_found" };
  return live.price <= c.snapshot.price * (1 + VERIFY_TOLERANCE) ? { kind: "verified", live } : { kind: "stale", live };
}

/**
 * "Exceptional" (v1): a verified deal whose live price is at or below the cached price (`le_cached`), and, when Google
 * insights are present, rated "low". Candidates already passed S1 and S3. Comparing the live price with the cached
 * history (`le_history`) is a later option for the owner, not used here.
 */
export function decideExceptional(outcome: VerifyOutcome, c: Candidate): { exceptional: boolean; liveRule: "le_cached" | null } {
  if (outcome.kind !== "verified") return { exceptional: false, liveRule: null };
  if (!(outcome.live.price <= c.snapshot.price)) return { exceptional: false, liveRule: null };
  const level = outcome.live.insights?.level;
  if (outcome.live.insights && level !== "low") return { exceptional: false, liveRule: null };
  return { exceptional: true, liveRule: "le_cached" };
}
