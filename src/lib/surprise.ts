import type { ExploreLead } from "@/lib/providers/serpapi";
import { CABINS, CURRENCIES, MARKET_CODES, type Cabin, type Currency, type Market, type SearchInput } from "@/lib/types";

/** Surprise Me: price-first, destination-agnostic hunting built on Google Flights Explore (one request per month searched). */

export const WINDOWS = { "7": "Next 7 days", "14": "Next 14 days", "30": "Next 30 days", "60": "Next 60 days", "90": "Next 90 days" } as const;
// Exactly Google Explore's three trip-length buckets (weekend / 1 week / 2 weeks), so a paid request is never filtered down to nothing.
export const LENGTHS = {
  weekend: { label: "Weekend (2–3 nights)", min: 2, max: 3 },
  week: { label: "About a week (5–8 nights)", min: 5, max: 8 },
  "two-weeks": { label: "About two weeks (10–15 nights)", min: 10, max: 15 },
} as const;
/** Months of Explore data per hunt: each month is one paid request (then cached for 30 minutes). A 90-day window spans up to 4. */
export const DEPTHS = { quick: { label: "Quick hunt", months: 1 }, deep: { label: "Deep hunt", months: 2 }, max: { label: "Maximum hunt", months: 4 } } as const;
/** A month segment shorter than this is folded out of the plan: one paid request for a day or two of departures is poor value. */
const MIN_SEGMENT_DAYS = 7;

export type WindowKey = keyof typeof WINDOWS;
export type LengthKey = keyof typeof LENGTHS;
export type DepthKey = keyof typeof DEPTHS;

export interface SurprisePlan {
  origin: string;
  window: WindowKey;
  length: LengthKey;
  depth: DepthKey;
  oneWay: boolean;
  adults: number;
  cabin: Cabin;
  currency: Currency;
  market: Market;
  maxPrice?: number;
  directOnly: boolean;
  /** Window split by calendar month: Explore prices one month at a time. */
  months: { start: string; end: string }[];
}

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const pick = <T extends string>(v: string | undefined, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

/** Validates query params into a plan. Origin is the only required field; everything else has an editable default. */
export function parseSurprise(raw: Record<string, string | undefined>, known: (code: string) => boolean, now = new Date()): { ok: true; plan: SurprisePlan } | { ok: false; error?: string } {
  const origin = (raw.origin ?? "").trim().toUpperCase();
  if (!origin) return { ok: false };
  if (!/^[A-Z]{3}$/.test(origin) || !known(origin)) return { ok: false, error: "Choose your departure airport or city from the suggestions." };
  const window = pick(raw.window, Object.keys(WINDOWS) as WindowKey[], "30");
  const length = pick(raw.length, Object.keys(LENGTHS) as LengthKey[], "week");
  const depth = pick(raw.depth, Object.keys(DEPTHS) as DepthKey[], "quick");
  const adults = Math.min(9, Math.max(1, Math.floor(Number(raw.adults) || 1)));
  const budget = Math.floor(Number(raw.maxPrice));
  // Departures start on the next UTC day: same-day Explore prices are rarely still bookable.
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + DAY;
  const end = start + (Number(window) - 1) * DAY;
  const months: SurprisePlan["months"] = [];
  for (let t = start; t <= end; ) {
    const d = new Date(t);
    const monthEnd = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0);
    const segEnd = Math.min(monthEnd, end);
    if (!months.length || (segEnd - t) / DAY + 1 >= MIN_SEGMENT_DAYS) months.push({ start: iso(t), end: iso(segEnd) });
    t = monthEnd + DAY;
  }
  return {
    ok: true,
    plan: {
      origin, window, length, depth, months,
      oneWay: raw.oneWay === "1",
      adults,
      cabin: pick(raw.cabin, CABINS, "economy"),
      currency: pick(raw.currency, CURRENCIES, "USD"),
      market: pick(raw.market, MARKET_CODES, "us"),
      maxPrice: budget > 0 ? budget : undefined,
      directOnly: raw.direct === "1",
    },
  };
}

/** One "anywhere" search per month the hunt depth covers; the rest are offered as "Keep hunting". */
export function huntInputs(p: SurprisePlan): { searched: SearchInput[]; remaining: number } {
  // One-way trips have no length; a fixed bucket keeps the cache key (and the paid request) the same whatever length is selected.
  const { min, max } = p.oneWay ? LENGTHS.week : LENGTHS[p.length];
  const searched = p.months.slice(0, DEPTHS[p.depth].months).map((m) => ({
    origin: p.origin, destinations: ["ANY"], dateMode: "flexible" as const, windowStart: m.start, windowEnd: m.end,
    tripMin: min, tripMax: max, oneWay: p.oneWay, adults: p.adults, cabin: p.cabin, currency: p.currency, market: p.market,
    maxPrice: p.maxPrice, directOnly: p.directOnly,
  }));
  return { searched, remaining: Math.max(0, p.months.length - searched.length) };
}

/** The next depth that covers more months, if any. */
export function nextDepth(p: SurprisePlan): DepthKey | null {
  const order: DepthKey[] = ["quick", "deep", "max"];
  return order.slice(order.indexOf(p.depth) + 1).find((d) => DEPTHS[d].months > DEPTHS[p.depth].months && p.months.length > DEPTHS[p.depth].months) ?? null;
}

/**
 * Pure price ranking: the cheapest lead per destination across every month searched, cheapest first.
 * No popularity, distance, stops or variety adjustments. Ties break on airport code only so the order is stable.
 */
export function rankByPrice(lists: ExploreLead[][]): ExploreLead[] {
  const best = new Map<string, ExploreLead>();
  for (const l of lists.flat()) {
    const cur = best.get(l.destination);
    if (!cur || l.price < cur.price) best.set(l.destination, l);
  }
  return [...best.values()].sort((a, b) => a.price - b.price || a.destination.localeCompare(b.destination));
}
