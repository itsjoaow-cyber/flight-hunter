import "server-only";
import type { Deal, SearchInput } from "@/lib/types";
import { ProviderError, providerFetch, type FlightProvider } from "./types";

interface TpRow {
  /** City codes (e.g. NYC); the *_airport fields hold the actual airports. */
  origin: string;
  destination: string;
  origin_airport?: string;
  destination_airport?: string;
  price: number;
  airline?: string;
  departure_at: string;
  return_at?: string;
  transfers?: number;
  return_transfers?: number;
  duration?: number;
  link?: string;
}

const DAY = 86_400_000;

function months(input: SearchInput): string[] {
  if (input.dateMode === "exact") return [input.departDate!];
  const out = new Set<string>();
  for (let t = Date.parse(input.windowStart!); t <= Date.parse(input.windowEnd!); t += DAY)
    out.add(new Date(t).toISOString().slice(0, 7));
  return [...out].slice(0, 3);
}

/** Keeps only rows that fit the user's window and trip length (month queries return the whole month). */
export function fitsWindow(row: { departure_at: string; return_at?: string }, input: SearchInput): boolean {
  const dep = row.departure_at.slice(0, 10);
  if (input.dateMode === "exact") {
    return dep === input.departDate && (input.oneWay || row.return_at?.slice(0, 10) === input.returnDate);
  }
  if (dep < input.windowStart! || dep > input.windowEnd!) return false;
  if (input.oneWay) return true;
  if (!row.return_at) return false;
  const nights = Math.round((Date.parse(row.return_at.slice(0, 10)) - Date.parse(dep)) / DAY);
  return nights >= input.tripMin! && nights <= input.tripMax!;
}

/** Returns null when the row doesn't say which airports it uses: we never show a city code as an airport. */
export function mapTpRow(row: TpRow, input: SearchInput, currency: string, fetchedAt: string): Deal | null {
  if (!row.origin_airport || !row.destination_airport) return null;
  const marker = process.env.TRAVELPAYOUTS_MARKER;
  const url = new URL(row.link ?? `/search/${row.origin}${row.destination}`, "https://www.aviasales.com");
  if (marker) url.searchParams.set("marker", marker);
  return {
    id: `tp:${row.origin_airport}-${row.destination_airport}-${row.departure_at}-${row.return_at ?? ""}-${row.price}`,
    provider: "travelpayouts",
    providerName: "Travelpayouts (Aviasales data)",
    dataKind: "cached",
    origin: row.origin_airport,
    destination: row.destination_airport,
    departDate: row.departure_at.slice(0, 10),
    returnDate: row.return_at?.slice(0, 10),
    // Cached prices are per adult in economy; a multi-adult total is our estimate, flagged as such.
    priceTotal: row.price * input.adults,
    priceIsEstimate: input.adults > 1,
    currency,
    adults: input.adults,
    cabin: "economy",
    stops: Math.max(row.transfers ?? 0, row.return_transfers ?? 0),
    durationMinutes: row.duration || undefined,
    carrier: row.airline,
    fetchedAt,
    bookingUrl: url.toString(),
    bookingLabel: "Check live price on Aviasales",
  };
}

export const travelpayoutsProvider: FlightProvider = {
  id: "travelpayouts",
  name: "Travelpayouts",
  kind: "cached",
  supportsAnywhere: true,
  economyOnly: true,
  configured: () => process.env.TRAVELPAYOUTS_ENABLED !== "0" && Boolean(process.env.TRAVELPAYOUTS_TOKEN),

  async search(input, signal) {
    const dests = input.destinations[0] === "ANY" ? [undefined] : input.destinations;
    const jobs = dests.flatMap((destination) => months(input).map((m) => ({ destination, m })));
    const settled = await Promise.allSettled(
      jobs.slice(0, 8).map(async ({ destination, m }) => {
        const q = new URLSearchParams({
          origin: input.origin,
          departure_at: m,
          one_way: String(input.oneWay),
          direct: String(input.directOnly),
          currency: input.currency.toLowerCase(),
          sorting: "price",
          unique: "false",
          limit: "100",
        });
        if (destination) q.set("destination", destination);
        if (input.dateMode === "exact" && input.returnDate) q.set("return_at", input.returnDate);
        const res = await providerFetch(
          `https://api.travelpayouts.com/aviasales/v3/prices_for_dates?${q}`,
          { signal, headers: { "X-Access-Token": process.env.TRAVELPAYOUTS_TOKEN!, Accept: "application/json" } },
          "Travelpayouts",
        );
        const body = (await res.json()) as { success?: boolean; data?: TpRow[]; currency?: string };
        if (body.success !== true || !Array.isArray(body.data))
          throw new ProviderError("unavailable", "Travelpayouts returned an invalid discovery response");
        const fetchedAt = new Date().toISOString();
        const currency = (body.currency ?? input.currency).toUpperCase();
        return (body.data ?? [])
          .filter((r) => fitsWindow(r, input))
          .map((r) => mapTpRow(r, input, currency, fetchedAt))
          .filter((d): d is Deal => d !== null);
      }),
    );
    const ok = settled.filter((r) => r.status === "fulfilled").flatMap((r) => r.value);
    if (!ok.length) {
      const failed = settled.find((r) => r.status === "rejected");
      if (failed) throw failed.reason;
    }
    return ok;
  },
};
