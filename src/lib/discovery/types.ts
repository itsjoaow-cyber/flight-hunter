import type { PriceCoverage } from "@/lib/types";

/** Public status of a discovery deal. Only "cached" and "verified" are ever shown. */
export type DiscoveryStatus = "cached" | "verified" | "stale" | "expired";

/**
 * A deal found by the discovery engine (docs/discovery-engine.md). Cached and live prices are separate fields and are
 * never merged: the cached claim is always about `cached.price` at `cached.fetchedAt`, and the live side exists only
 * once a SerpApi recheck found a matching nonstop fare.
 */
export interface DiscoveryDeal {
  id: string;
  scopeKey: string;
  origin: string;
  destination: string;
  departDate: string;
  returnDate: string;
  adults: number;
  cabin: string;
  currency: string;
  market: string;
  stops: number;
  carrier?: string;
  status: DiscoveryStatus;
  /** Only ever true on verified deals (enforced in the database too). */
  exceptional: boolean;
  cached: { price: number; fetchedAt: string; priceCoverage: PriceCoverage; bookingUrl: string };
  live?: {
    price: number;
    /** Round trips: Google's cheapest pairing for the outbound, shown as "from". */
    isEstimate: boolean;
    checkedAt: string;
    priceCoverage: PriceCoverage;
    googlePriceLevel?: "low" | "typical" | "high";
    googleTypicalLow?: number;
    googleTypicalHigh?: number;
  };
  /** The cached price compared with the cheapest cached prices we recorded for the same scope. */
  history?: { points: number; days: number; median: number; percentBelow: number };
  liveRule?: "le_cached";
  firstSeenAt: string;
  updatedAt: string;
  expiresAt: string;
}

/** A stored deal, including the server-only `published` flag (never selected by public readers). */
export interface DiscoveryDealRecord extends DiscoveryDeal {
  published: boolean;
}
