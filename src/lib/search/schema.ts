import { z } from "zod";
import { CABINS, CURRENCIES, MARKET_CODES, REGION_CODES, type SearchInput } from "@/lib/types";

const iata = z
  .string({ error: "Choose your departure airport or city" })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Use a 3-letter airport or city code, e.g. LIS");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const blankToUndef = (v: unknown) => (v === "" || v == null ? undefined : v);
const optInt = (min: number, max: number) => z.preprocess(blankToUndef, z.coerce.number().int().min(min).max(max).optional());
const flag = z.preprocess((v) => v === "1" || v === "on" || v === "true" || v === true, z.boolean());

export const MAX_DESTINATIONS = 5;
export const MAX_WINDOW_DAYS = 62;
export const MAX_DAYS_AHEAD = 360;

const raw = z.object({
  origin: iata,
  to: z.string({ error: "Add a destination or choose Anywhere" }).trim().min(1, "Add a destination or choose Anywhere").max(40),
  dateMode: z.preprocess(blankToUndef, z.enum(["exact", "flexible"]).default("exact")),
  depart: z.preprocess(blankToUndef, isoDate.optional()),
  return: z.preprocess(blankToUndef, isoDate.optional()),
  from: z.preprocess(blankToUndef, isoDate.optional()),
  until: z.preprocess(blankToUndef, isoDate.optional()),
  tripMin: optInt(1, 30),
  tripMax: optInt(1, 30),
  oneWay: flag,
  adults: z.preprocess(blankToUndef, z.coerce.number().int().min(1, "At least 1 traveller").max(9, "Max 9 travellers").default(1)),
  cabin: z.preprocess(blankToUndef, z.enum(CABINS).default("economy")),
  maxPrice: z.preprocess(blankToUndef, z.coerce.number().positive("Budget must be positive").max(100000).optional()),
  currency: z.preprocess(blankToUndef, z.enum(CURRENCIES).default("EUR")),
  market: z.preprocess(blankToUndef, z.enum(MARKET_CODES).default("us")),
  compare: z.preprocess(blankToUndef, z.enum(MARKET_CODES).optional()),
  direct: flag,
  region: z.preprocess(blankToUndef, z.enum(REGION_CODES).optional()),
});

export type SearchErrors = Partial<Record<string, string>>;
export type ParseResult = { ok: true; value: SearchInput } | { ok: false; errors: SearchErrors };

const DAY = 86_400_000;
const toTime = (d: string) => Date.parse(`${d}T00:00:00Z`);

export function todayUTC(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Optional airport knowledge (server passes the dataset; the browser bundle doesn't need it). */
export interface AreaLookup {
  area(code: string): string[];
}

/** Validates user input from URL params or a form. `now` is injectable for tests. */
export function parseSearch(input: Record<string, unknown>, now = new Date(), places?: AreaLookup): ParseResult {
  const r = raw.safeParse(input);
  if (!r.success) {
    const errors: SearchErrors = {};
    for (const issue of r.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { ok: false, errors };
  }
  const v = r.data;
  const errors: SearchErrors = {};
  const today = toTime(todayUTC(now));
  const latest = today + MAX_DAYS_AHEAD * DAY;

  const toRaw = v.to.toUpperCase();
  let destinations: string[];
  if (toRaw === "ANY" || toRaw === "ANYWHERE") destinations = ["ANY"];
  else {
    destinations = [...new Set(toRaw.split(/[\s,]+/).filter(Boolean))];
    if (destinations.some((d) => !/^[A-Z]{3}$/.test(d))) errors.to = "Use 3-letter codes separated by commas, or Anywhere";
    else if (destinations.length > MAX_DESTINATIONS) errors.to = `Up to ${MAX_DESTINATIONS} destinations per search`;
    else if (destinations.includes(v.origin)) errors.to = "Destination can't be the same as origin";
    else if (places) {
      // e.g. NYC → EWR: Newark is one of New York's airports, so this isn't a real trip.
      const from = new Set(places.area(v.origin));
      const clash = destinations.find((d) => places.area(d).some((a) => from.has(a)));
      if (clash) errors.to = `${clash} shares an airport with ${v.origin}`;
    }
  }

  const out: SearchInput = {
    origin: v.origin,
    destinations,
    dateMode: v.dateMode,
    oneWay: v.oneWay,
    adults: v.adults,
    cabin: v.cabin,
    maxPrice: v.maxPrice,
    currency: v.currency,
    market: v.market,
    compareMarket: v.compare,
    region: destinations[0] === "ANY" ? v.region : undefined,
    directOnly: v.direct,
  };
  // Quota cap: comparison is one supplier search per market, so exact dates and a single destination only.
  if (v.compare === v.market) errors.compare = "Pick a different market to compare with";
  else if (v.compare && (v.dateMode !== "exact" || destinations.length !== 1 || destinations[0] === "ANY"))
    errors.compare = "Market comparison needs exact dates and one destination";

  const checkDay = (d: string, field: string) => {
    const t = toTime(d);
    // Date.parse rolls impossible days over ("2027-02-30" → March 2), so the day must survive a round trip.
    if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== d) {
      errors[field] = "Invalid date";
      return NaN; // so later "after departure" checks don't overwrite the message with the rolled-over date
    }
    if (t < today) errors[field] = "Date is in the past";
    else if (t > latest) errors[field] = `Airlines rarely sell more than ${MAX_DAYS_AHEAD} days ahead`;
    return t;
  };

  if (v.dateMode === "exact") {
    if (!v.depart) errors.depart = "Pick a departure date";
    else {
      const d = checkDay(v.depart, "depart");
      out.departDate = v.depart;
      if (!v.oneWay) {
        if (!v.return) errors.return = "Pick a return date or choose one-way";
        else if (checkDay(v.return, "return") < d) errors.return = "Return must be on or after departure";
        else out.returnDate = v.return;
      }
    }
  } else {
    if (!v.from) errors.from = "Pick the earliest departure";
    if (!v.until) errors.until = "Pick the latest departure";
    if (v.from && v.until) {
      const a = checkDay(v.from, "from");
      const b = checkDay(v.until, "until");
      if (b < a) errors.until = "Window end must be after start";
      else if ((b - a) / DAY > MAX_WINDOW_DAYS) errors.until = `Flexible windows are limited to ${MAX_WINDOW_DAYS} days`;
      out.windowStart = v.from;
      out.windowEnd = v.until;
    }
    if (!v.oneWay) {
      const min = v.tripMin ?? 3;
      const max = v.tripMax ?? Math.max(min, 7);
      if (max < min) errors.tripMax = "Max nights must be at least min nights";
      out.tripMin = min;
      out.tripMax = max;
    }
  }

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: out };
}

/** Inverse of parseSearch, for links (saved searches, re-run). */
export function searchToParams(s: SearchInput): URLSearchParams {
  const p = new URLSearchParams({ origin: s.origin, to: s.destinations.join(","), dateMode: s.dateMode });
  const set = (k: string, v: string | number | undefined) => {
    if (v !== undefined) p.set(k, String(v));
  };
  set("depart", s.departDate);
  set("return", s.returnDate);
  set("from", s.windowStart);
  set("until", s.windowEnd);
  set("tripMin", s.tripMin);
  set("tripMax", s.tripMax);
  if (s.oneWay) p.set("oneWay", "1");
  if (s.directOnly) p.set("direct", "1");
  p.set("adults", String(s.adults));
  p.set("cabin", s.cabin);
  set("maxPrice", s.maxPrice);
  p.set("currency", s.currency);
  p.set("market", s.market ?? "us");
  set("compare", s.compareMarket);
  set("region", s.region);
  return p;
}

/**
 * Concrete (depart, return?) pairs for providers that need exact dates.
 * Spreads samples across the window instead of querying every day (quota discipline).
 */
export function datePairs(s: SearchInput, maxPairs: number): { depart: string; ret?: string }[] {
  if (s.dateMode === "exact") return [{ depart: s.departDate!, ret: s.returnDate }];
  const start = toTime(s.windowStart!);
  const days = Math.round((toTime(s.windowEnd!) - start) / DAY);
  const lengths = s.oneWay ? [0] : [...new Set([s.tripMin!, Math.round((s.tripMin! + s.tripMax!) / 2), s.tripMax!])];
  const departs = Math.max(1, Math.min(days + 1, Math.floor(maxPairs / lengths.length)));
  const pairs: { depart: string; ret?: string }[] = [];
  for (let i = 0; i < departs; i++) {
    const offset = departs === 1 ? 0 : Math.round((days * i) / (departs - 1));
    const d = new Date(start + offset * DAY);
    for (const n of lengths) {
      pairs.push({
        depart: d.toISOString().slice(0, 10),
        ret: s.oneWay ? undefined : new Date(d.getTime() + n * DAY).toISOString().slice(0, 10),
      });
    }
  }
  return [...new Map(pairs.map((p) => [`${p.depart}/${p.ret}`, p])).values()].slice(0, maxPairs);
}

export function describeSearch(s: SearchInput): string {
  const to = s.destinations[0] === "ANY" ? "anywhere" : s.destinations.join(", ");
  const when =
    s.dateMode === "exact"
      ? `${s.departDate}${s.returnDate ? ` to ${s.returnDate}` : " one-way"}`
      : `${s.windowStart} to ${s.windowEnd}${s.oneWay ? " one-way" : `, ${s.tripMin}-${s.tripMax} nights`}`;
  return `${s.origin} → ${to} · ${when} · ${s.adults} adult${s.adults > 1 ? "s" : ""} · ${s.cabin.replace("_", " ")}`;
}
