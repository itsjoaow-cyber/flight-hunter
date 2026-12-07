import type { SupabaseClient } from "@supabase/supabase-js";
import type { DiscoveryDeal, DiscoveryDealRecord, DiscoveryStatus } from "@/lib/discovery/types";
import { DISCOVERY_LIST_LIMIT } from "@/lib/discovery/visibility";
import type { PriceCoverage } from "@/lib/types";
import { can } from "./policy";

/**
 * Public discovery-deal reads shared by MemoryStore, SupabaseStore and the anonymous reader (public.ts).
 * The Supabase column list matches the column grant in 20261207000000_discovery.sql: never run_id or published.
 */
export const DISCOVERY_COLUMNS = [
  "id", "scope_key", "origin", "destination", "depart_date", "return_date", "adults", "cabin", "currency", "market", "stops", "carrier",
  "cached_price", "cached_fetched_at", "cached_price_coverage", "cached_booking_url",
  "live_price", "live_price_is_estimate", "live_checked_at", "live_price_coverage", "google_price_level", "google_typical_low", "google_typical_high",
  "history_points", "history_days", "history_median", "cached_percent_below", "live_rule",
  "status", "exceptional", "first_seen_at", "updated_at", "expires_at",
].join(",");

export interface DiscoveryDealRow {
  id: string; scope_key: string; origin: string; destination: string; depart_date: string; return_date: string; adults: number; cabin: string;
  currency: string; market: string; stops: number; carrier: string | null;
  cached_price: number | string; cached_fetched_at: string; cached_price_coverage: PriceCoverage; cached_booking_url: string;
  live_price: number | string | null; live_price_is_estimate: boolean | null; live_checked_at: string | null; live_price_coverage: PriceCoverage | null;
  google_price_level: "low" | "typical" | "high" | null; google_typical_low: number | string | null; google_typical_high: number | string | null;
  history_points: number | null; history_days: number | null; history_median: number | string | null; cached_percent_below: number | null;
  live_rule: "le_cached" | null; status: DiscoveryStatus; exceptional: boolean; first_seen_at: string; updated_at: string; expires_at: string;
}

const num = (v: number | string | null | undefined) => (v == null ? undefined : Number(v));

export function toDiscoveryDeal(r: DiscoveryDealRow): DiscoveryDeal {
  const livePrice = num(r.live_price);
  const median = num(r.history_median);
  return {
    id: r.id, scopeKey: r.scope_key, origin: r.origin, destination: r.destination, departDate: r.depart_date, returnDate: r.return_date,
    adults: r.adults, cabin: r.cabin, currency: r.currency, market: r.market, stops: r.stops, carrier: r.carrier ?? undefined,
    status: r.status,
    // Defence in depth: the database already refuses exceptional on anything but a verified row.
    exceptional: r.exceptional && r.status === "verified" && livePrice !== undefined,
    cached: { price: Number(r.cached_price), fetchedAt: r.cached_fetched_at, priceCoverage: r.cached_price_coverage, bookingUrl: r.cached_booking_url },
    live:
      livePrice !== undefined && r.live_checked_at
        ? {
            price: livePrice, isEstimate: r.live_price_is_estimate ?? true, checkedAt: r.live_checked_at, priceCoverage: r.live_price_coverage ?? "unknown",
            googlePriceLevel: r.google_price_level ?? undefined, googleTypicalLow: num(r.google_typical_low), googleTypicalHigh: num(r.google_typical_high),
          }
        : undefined,
    history:
      r.history_points != null && r.history_days != null && median !== undefined && r.cached_percent_below != null
        ? { points: r.history_points, days: r.history_days, median, percentBelow: r.cached_percent_below }
        : undefined,
    liveRule: r.live_rule ?? undefined,
    firstSeenAt: r.first_seen_at, updatedAt: r.updated_at, expiresAt: r.expires_at,
  };
}

/** Exceptional first, then verified before cached, then most recently updated. */
export function sortDiscoveryDeals<T extends DiscoveryDeal>(deals: T[]): T[] {
  return [...deals].sort(
    (a, b) =>
      Number(b.exceptional) - Number(a.exceptional) ||
      Number(b.status === "verified") - Number(a.status === "verified") ||
      b.updatedAt.localeCompare(a.updatedAt),
  );
}

/** Supabase read through the caller's client (anon or signed-in); RLS limits it to published rows. */
export async function readDiscoveryDeals(sb: Pick<SupabaseClient, "from">, now: number, allowCached: boolean): Promise<DiscoveryDeal[]> {
  const { data, error } = await sb
    .from("discovery_deals")
    .select(DISCOVERY_COLUMNS)
    .in("status", allowCached ? ["cached", "verified"] : ["verified"])
    .gt("expires_at", new Date(now).toISOString())
    // Same order as sortDiscoveryDeals, so the limit never cuts an exceptional deal for a newer ordinary one.
    // status desc puts "verified" before "cached".
    .order("exceptional", { ascending: false })
    .order("status", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(DISCOVERY_LIST_LIMIT);
  if (error) {
    console.error("[supabase] discovery deals read failed", error.code);
    throw new Error("Database request failed");
  }
  // RLS returned only published rows; the policy check repeats the status and expiry rules.
  const rows = ((data ?? []) as unknown as DiscoveryDealRow[]).map(toDiscoveryDeal);
  return sortDiscoveryDeals(rows.filter((d) => can.viewDiscoveryDeal({ ...d, published: true }, now, allowCached)));
}

/** In-memory read with the same rules as the RLS policy plus the app's cached-card gate. */
export function memoryDiscoveryDeals(records: DiscoveryDealRecord[], now: number, allowCached: boolean): DiscoveryDeal[] {
  const visible = records.filter((r) => can.viewDiscoveryDeal(r, now, allowCached));
  return sortDiscoveryDeals(visible)
    .slice(0, DISCOVERY_LIST_LIMIT)
    .map((r) => {
      const deal: DiscoveryDeal & { published?: boolean } = { ...r };
      delete deal.published;
      return deal;
    });
}
