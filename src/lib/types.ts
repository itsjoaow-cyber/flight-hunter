export type Cabin = "economy" | "premium_economy" | "business" | "first";
export const CABINS: Cabin[] = ["economy", "premium_economy", "business", "first"];
export const CURRENCIES = ["USD", "EUR", "GBP", "BRL", "CAD", "MXN", "JPY", "CNY", "KRW", "INR", "AED", "AUD", "CHF", "SGD"] as const;
export type Currency = (typeof CURRENCIES)[number];
export const CURRENCY_LABELS: Record<Currency, string> = {
  USD: "US Dollar",
  EUR: "Euro",
  GBP: "British Pound",
  BRL: "Brazilian Real",
  CAD: "Canadian Dollar",
  MXN: "Mexican Peso",
  JPY: "Japanese Yen",
  CNY: "Chinese Yuan",
  KRW: "South Korean Won",
  INR: "Indian Rupee",
  AED: "UAE Dirham",
  AUD: "Australian Dollar",
  CHF: "Swiss Franc",
  SGD: "Singapore Dollar",
};

export const MARKET_CODES = ["us", "gb", "fr", "de", "br", "ca", "jp", "au", "in", "ae"] as const;
export type Market = (typeof MARKET_CODES)[number];
export const MARKET_LABELS: Record<Market, string> = {
  us: "United States",
  gb: "United Kingdom",
  fr: "France",
  de: "Germany",
  br: "Brazil",
  ca: "Canada",
  jp: "Japan",
  au: "Australia",
  in: "India",
  ae: "United Arab Emirates",
};

/** Validated search the user asked for. */
export interface SearchInput {
  origin: string;
  /** IATA codes, or ["ANY"] for "anywhere". */
  destinations: string[];
  dateMode: "exact" | "flexible";
  departDate?: string; // YYYY-MM-DD (exact)
  returnDate?: string; // YYYY-MM-DD (exact, optional = one-way)
  windowStart?: string; // flexible
  windowEnd?: string; // flexible
  tripMin?: number; // nights (flexible round trip)
  tripMax?: number;
  oneWay: boolean;
  adults: number;
  cabin: Cabin;
  maxPrice?: number;
  currency: Currency;
  /** Country market / point of sale requested from providers that support it. */
  market?: Market;
  /** Second market to price the same trip in (exact dates, one destination). */
  compareMarket?: Market;
  /** Anywhere searches only: limit destination ideas to one region. */
  region?: Region;
  directOnly: boolean;
}

/**
 * What kind of price this is. Only "live" is a bookable-offer price from a supplier.
 * "cached" = price observed earlier by a provider; "test" = provider sandbox; "sample" = demo data.
 */
export type DataKind = "live" | "cached" | "test" | "sample";

/**
 * Evidence for the displayed amount, independent of whether the source is live, cached, sandbox or sample.
 * Missing values from older saved/test fixtures are treated as unverified; never infer confirmation from dataKind.
 */
export type PriceEvidence = "current_quote" | "observed_price" | "unverified";

/**
 * Scope of the displayed amount. "all_in" is reserved for a party total that explicitly
 * includes mandatory charges and the baggage requested for this comparison.
 */
export type PriceCoverage = "all_in" | "fare_only" | "unknown";

/** Evidence about whether connecting legs are covered by one protected itinerary. */
export type ConnectionProtection = "protected" | "self_transfer" | "unknown";

export interface Deal {
  id: string;
  provider: string;
  providerName: string;
  dataKind: DataKind;
  /** What the provider actually proves about the displayed amount. Older stored deals may omit this and are unverified. */
  priceEvidence?: PriceEvidence;
  /** Price scope proved by the provider. Absence is unknown; a generic total field is not all-in evidence. */
  priceCoverage?: PriceCoverage;
  /** Provider-supplied connection protection. Absence is unknown, never inferred from a search filter. */
  connectionProtection?: ConnectionProtection;
  /** Actual airports flown (never a metro code): outbound first departure / last arrival. */
  origin: string;
  destination: string;
  /** Actual return-leg airports when they differ or are known (round trips). */
  returnOrigin?: string;
  returnDestination?: string;
  departDate: string;
  returnDate?: string;
  /** Total for all passengers in `currency`. */
  priceTotal: number;
  /** True when the total was derived (e.g. per-adult cached price × adults). */
  priceIsEstimate: boolean;
  currency: string;
  /** Country market used to source this fare, when the provider supports it. */
  market?: Market;
  adults: number;
  cabin: Cabin;
  stops: number;
  durationMinutes?: number;
  carrier?: string;
  /** Marketing flight numbers of the outbound (e.g. "B6 1057"), when the provider reports them. */
  flightNumbers?: string[];
  /** Ordered identities from the selected supplier itinerary. */
  segmentKeys?: string[];
  /** Local outbound departure / final arrival times ("HH:MM"), when the provider reports them. */
  departTime?: string;
  arriveTime?: string;
  /** Arrival is this many days after departure (overnight flights). */
  arriveDayOffset?: number;
  /** Opaque provider token for a later booking check (signed with the deal, never shown). */
  providerRef?: string;
  /** When we fetched it from the provider. */
  fetchedAt: string;
  /** When the provider itself observed the price (cached sources). */
  observedAt?: string;
  bookingUrl: string;
  bookingLabel: string;
  notable?: Notable;
  /** Google's own price rating for the searched trip, from the same SerpApi response. Never our savings claim. */
  priceInsights?: PriceInsights;
}

/**
 * Google Flights "price insights" for one searched route and date pair, parsed from the SerpApi
 * search response that produced the deal (no extra request). Attributed to Google wherever shown,
 * and never an input to `annotateNotable` or any "below similar" badge.
 */
export interface PriceInsights {
  source: "google_flights";
  priceLevel?: "low" | "typical" | "high";
  lowestPrice?: number;
  /** Google's typical price range for this trip, low to high. */
  typicalRange?: [number, number];
  /** Currency SerpApi answered in. */
  currency: string;
}

/** A comparison we can actually justify from data in hand. */
export interface Notable {
  percentBelow: number;
  baselineMedian: number;
  sampleSize: number;
  basis: string;
}

export type Role = "owner" | "admin" | "member";

export interface User {
  id: string;
  displayName: string;
  email?: string;
  demo: boolean;
}

export interface SavedSearch {
  id: string;
  ownerId: string;
  groupId: string | null;
  name: string;
  params: SearchInput;
  createdAt: string;
}

export interface SavedDeal {
  id: string;
  ownerId: string;
  groupId: string | null;
  deal: Deal;
  note: string | null;
  createdAt: string;
  score?: number;
  myReaction?: 1 | -1 | null;
  ownerName?: string;
}

export interface Group {
  id: string;
  name: string;
  createdBy: string;
  createdAt: string;
}

export interface GroupSummary extends Group {
  myRole: Role;
  memberCount: number;
}

export interface Member {
  userId: string;
  displayName: string;
  role: Role;
}

export interface GroupDetail extends GroupSummary {
  members: Member[];
  searches: SavedSearch[];
  deals: SavedDeal[];
  /** Only present for owner/admin. */
  inviteCode?: string;
}

export interface PriceAlert {
  id: string;
  ownerId: string;
  name: string;
  params: SearchInput;
  maxPrice: number;
  currency: string;
  lastPrice: number | null;
  /** Coverage of the most recently checked price. Missing legacy values are unknown. */
  lastPriceCoverage?: PriceCoverage;
  lastCheckedAt: string | null;
  triggeredAt: string | null;
  createdAt: string;
}

/** Cheapest fare seen when a saved search or price alert was checked. */
export interface PriceObservation {
  id: string;
  ownerId: string;
  targetType: "alert" | "search";
  targetId: string;
  observedAt: string;
  priceTotal: number;
  currency: string;
  dataKind: DataKind;
  /** Missing legacy values are treated as unknown. */
  priceCoverage?: PriceCoverage;
  provider: string;
  adults: number;
  departDate: string;
  returnDate: string | null;
}
export type NewObservation = Omit<PriceObservation, "id" | "ownerId" | "observedAt">;

/** In-app notice that an alert check found a fare at or below its target. */
export interface PriceNotification {
  id: string;
  ownerId: string;
  alertId: string;
  priceTotal: number;
  currency: string;
  dataKind: DataKind;
  /** Missing legacy values are treated as unknown. */
  priceCoverage?: PriceCoverage;
  createdAt: string;
  readAt: string | null;
}
export type NewNotification = Pick<PriceNotification, "alertId" | "priceTotal" | "currency" | "dataKind" | "priceCoverage">;

/** Destination regions for "anywhere" discovery (Google Travel Explore area ids). */
export const REGIONS = {
  europe: { label: "Europe", areaId: "/m/02j9z" },
  caribbean: { label: "Caribbean", areaId: "/m/0261m" },
  latam: { label: "South America", areaId: "/m/06n3y" },
  central: { label: "Central America", areaId: "/m/01tzh" },
  northam: { label: "North America", areaId: "/m/059g4" },
  asia: { label: "Asia", areaId: "/m/0j0k" },
  mideast: { label: "Middle East", areaId: "/m/04wsz" },
  africa: { label: "Africa", areaId: "/m/0dg3n1" },
  oceania: { label: "Oceania", areaId: "/m/05nrg" },
} as const;
export type Region = keyof typeof REGIONS;
export const REGION_CODES = Object.keys(REGIONS) as Region[];
