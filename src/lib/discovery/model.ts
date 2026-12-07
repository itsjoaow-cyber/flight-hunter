import type { ConnectionProtectionScope } from "@/lib/deals/compare";
import type { PriceCoverage } from "@/lib/types";

/** One cached Travelpayouts price we recorded: per adult, economy, fare only. Stored as `discovery_snapshots`. */
export interface Snapshot {
  provider: "travelpayouts";
  origin: string;
  destination: string;
  departDate: string;
  returnDate: string;
  nights: number;
  adults: 1;
  cabin: "economy";
  currency: string;
  market: string;
  priceCoverage: PriceCoverage;
  connectionScope: ConnectionProtectionScope;
  stops: number;
  price: number;
  providerExpiresAt?: string;
  fetchedAt: string;
  runId: string;
  /** Not stored with the snapshot; carried to the deal row. */
  bookingUrl: string;
  carrier?: string;
  /** Which response in this run the row came from, for the same-response cohort signal. */
  responseId: number;
}

/** A stored snapshot as read back for the baseline. */
export type HistorySnapshot = Pick<Snapshot, "origin" | "destination" | "departDate" | "returnDate" | "nights" | "adults" | "cabin" | "currency" | "market" | "priceCoverage" | "connectionScope" | "price" | "fetchedAt" | "runId">;

/** S1: the cached price against the cheapest cached prices we recorded for the same scope. */
export interface HistorySignal {
  points: number;
  days: number;
  median: number;
  percentBelow: number;
}

/** S3: the cached price against the other date pairs in the same response. */
export interface CohortSignal {
  dates: number;
  median: number;
}

export interface Candidate {
  snapshot: Snapshot;
  scope: string;
  dealKey: string;
  history: HistorySignal;
  cohort: CohortSignal;
}

export interface GoogleInsights {
  level?: "low" | "typical" | "high";
  typicalLow?: number;
  typicalHigh?: number;
}

/** A matching nonstop fare from the live recheck. Round trips: Google's cheapest pairing for the outbound. */
export interface LiveFare {
  price: number;
  isEstimate: true;
  checkedAt: string;
  priceCoverage: PriceCoverage;
  insights?: GoogleInsights;
}

export type VerifyOutcome =
  | { kind: "verified"; live: LiveFare }
  | { kind: "stale"; live: LiveFare }
  | { kind: "not_found" }
  | { kind: "unverified" };

/** What a run needs to know about a deal it has stored before. */
export interface ExistingDeal {
  firstSeenAt: Date;
  status: "cached" | "verified" | "stale" | "expired";
  /** The stored live price, present on verified deals. */
  livePrice?: number;
}

/**
 * A cached-side refresh of an existing verified deal that this run could not recheck (no verification budget, cap
 * reached, or verification stopped). Live columns, status and `published` are left as they are, so the card shows
 * "Last verified X h ago" rather than being downgraded to cached.
 */
export type CachedRefresh = Pick<
  DealUpsert,
  "scope_key" | "cached_price" | "cached_fetched_at" | "cached_price_coverage" | "cached_booking_url" | "carrier" |
  "history_points" | "history_days" | "history_median" | "cached_percent_below" | "updated_at" | "expires_at" | "run_id"
> & {
  /** Set only to clear the badge when the new cached price fell below the stored live price. */
  exceptional?: false;
  live_rule?: null;
};

/** The row the engine upserts into `discovery_deals` (snake_case, as stored). */
export interface DealUpsert {
  scope_key: string;
  origin: string;
  destination: string;
  depart_date: string;
  return_date: string;
  adults: number;
  cabin: string;
  currency: string;
  market: string;
  stops: number;
  carrier: string | null;
  cached_price: number;
  cached_fetched_at: string;
  cached_price_coverage: PriceCoverage;
  cached_booking_url: string;
  live_price: number | null;
  live_price_is_estimate: boolean | null;
  live_checked_at: string | null;
  live_price_coverage: PriceCoverage | null;
  google_price_level: "low" | "typical" | "high" | null;
  google_typical_low: number | null;
  google_typical_high: number | null;
  history_points: number;
  history_days: number;
  history_median: number;
  cached_percent_below: number;
  live_rule: "le_cached" | null;
  status: "cached" | "verified" | "stale";
  exceptional: boolean;
  published: boolean;
  updated_at: string;
  expires_at: string;
  run_id: string;
}
