import type { DiscoveryConfig } from "./config";
import type { Snapshot } from "./model";
import type { PlannedRequest } from "./plan";

const DAY = 86_400_000;
/** Rows per Travelpayouts request, passed explicitly. A response this long may be truncated. */
export const TP_LIMIT = 100;
export const MIN_NIGHTS = 3;
export const MAX_NIGHTS = 21;
export const MIN_LEAD_DAYS = 7;

/**
 * Cached prices for one origin → destination → month (Aviasales Data API v3, already used by travelpayouts.ts).
 * Round trips, nonstop only, cheapest first, `limit=100` explicitly. The token header is added by the caller.
 */
export function tpUrl(req: PlannedRequest, cfg: Pick<DiscoveryConfig, "currency">): string {
  const q = new URLSearchParams({
    origin: req.origin,
    destination: req.destination,
    departure_at: req.month,
    one_way: "false",
    direct: "true",
    currency: cfg.currency.toLowerCase(),
    sorting: "price",
    unique: "false",
    limit: String(TP_LIMIT),
  });
  return `https://api.travelpayouts.com/aviasales/v3/prices_for_dates?${q}`;
}

interface TpRow {
  origin?: unknown;
  destination?: unknown;
  origin_airport?: unknown;
  destination_airport?: unknown;
  price?: unknown;
  airline?: unknown;
  departure_at?: unknown;
  return_at?: unknown;
  transfers?: unknown;
  return_transfers?: unknown;
  link?: unknown;
  expires_at?: unknown;
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const iata = (v: unknown) => (typeof v === "string" && /^[A-Z]{3}$/.test(v) ? v : undefined);
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);

export interface ParseContext {
  req: PlannedRequest;
  cfg: Pick<DiscoveryConfig, "currency" | "market">;
  now: Date;
  runId: string;
  responseId: number;
  /** Country of an actual airport, or undefined when unknown (the row is then dropped). */
  countryOf: (code: string) => string | undefined;
  marker?: string;
}

/**
 * Rows we keep: both actual airports named (never a city code), different countries, the planned route,
 * departure at least 7 days ahead, 3–21 nights, nonstop both ways, a positive price, not past `expires_at`.
 */
export function parseTpResponse(body: unknown, ctx: ParseContext): { snapshots: Snapshot[]; truncated: boolean; currencyMismatch: boolean } {
  const b = (body ?? {}) as { data?: unknown; currency?: unknown };
  const rows = Array.isArray(b.data) ? (b.data as TpRow[]) : [];
  const currency = (str(b.currency) ?? ctx.cfg.currency).toUpperCase();
  // We never convert prices: a response in another currency contributes nothing.
  if (currency !== ctx.cfg.currency) return { snapshots: [], truncated: rows.length >= TP_LIMIT, currencyMismatch: true };
  const today = Date.parse(ctx.now.toISOString().slice(0, 10));
  const fetchedAt = ctx.now.toISOString();
  const out: Snapshot[] = [];
  for (const r of rows) {
    const origin = iata(r.origin_airport);
    const destination = iata(r.destination_airport);
    const departDate = date(r.departure_at);
    const returnDate = date(r.return_at);
    const price = typeof r.price === "number" && Number.isFinite(r.price) ? r.price : NaN;
    if (!origin || !destination || !departDate || !returnDate || !(price > 0)) continue;
    if (origin !== ctx.req.origin || destination !== ctx.req.destination) continue;
    const from = ctx.countryOf(origin);
    const to = ctx.countryOf(destination);
    if (!from || !to || from === to) continue;
    if (Date.parse(departDate) < today + MIN_LEAD_DAYS * DAY) continue;
    const nights = Math.round((Date.parse(returnDate) - Date.parse(departDate)) / DAY);
    if (nights < MIN_NIGHTS || nights > MAX_NIGHTS) continue;
    // Nonstop must be stated for both directions: a missing field is not evidence of a nonstop flight.
    if (r.transfers !== 0 || r.return_transfers !== 0) continue;
    const expires = str(r.expires_at);
    if (expires && !(Date.parse(expires) > ctx.now.getTime())) continue;
    const url = new URL(str(r.link) ?? `/search/${str(r.origin) ?? origin}${str(r.destination) ?? destination}`, "https://www.aviasales.com");
    if (url.protocol !== "https:" || url.hostname !== "www.aviasales.com") continue;
    if (ctx.marker) url.searchParams.set("marker", ctx.marker);
    out.push({
      provider: "travelpayouts",
      origin, destination, departDate, returnDate, nights,
      adults: 1, cabin: "economy", currency, market: ctx.cfg.market,
      priceCoverage: "fare_only", connectionScope: "nonstop", stops: 0,
      price, providerExpiresAt: expires ? new Date(expires).toISOString() : undefined,
      fetchedAt, runId: ctx.runId, bookingUrl: url.toString(), carrier: str(r.airline), responseId: ctx.responseId,
    });
  }
  return { snapshots: out, truncated: rows.length >= TP_LIMIT, currencyMismatch: false };
}
