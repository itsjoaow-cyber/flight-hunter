import "server-only";
import { datePairs } from "@/lib/search/schema";
import { isoDurationToMinutes } from "@/lib/format";
import type { Deal, SearchInput } from "@/lib/types";
import { providerFetch, type FlightProvider } from "./types";

/**
 * Max offer requests per user search: flexible windows are sampled, not exhaustively queried.
 * Metro codes (NYC, PAR…) are sent as-is: Duffel accepts IATA city codes natively (verified in sandbox,
 * one request returns offers from several airports), so metros never multiply the request count.
 * Duffel also treats some airport codes as cities (LAX → LAX, ONT, VNY…); runSearch filters results
 * back to the airports the user actually picked.
 */
export const DUFFEL_MAX_REQUESTS = 6;

interface DuffelSegment {
  origin: { iata_code: string };
  destination: { iata_code: string };
  operating_carrier?: { name?: string };
}
interface DuffelOffer {
  id: string;
  total_amount: string;
  total_currency: string;
  live_mode: boolean;
  owner?: { name?: string };
  slices: { duration?: string | null; segments: DuffelSegment[] }[];
}

export function mapDuffelOffer(
  o: DuffelOffer,
  ctx: { origin: string; destination: string; depart: string; ret?: string; input: SearchInput; fetchedAt: string },
): Deal {
  const durations = o.slices.map((s) => isoDurationToMinutes(s.duration));
  // Actual airports from the segments: a metro (or city-like code such as LAX) can resolve to several airports.
  const [out, back] = o.slices;
  const origin = out.segments[0]?.origin.iata_code ?? ctx.origin;
  const destination = out.segments.at(-1)?.destination.iata_code ?? ctx.destination;
  const returnOrigin = back?.segments[0]?.origin.iata_code;
  const returnDestination = back?.segments.at(-1)?.destination.iata_code;
  return {
    id: `duffel:${o.id}`,
    provider: "duffel",
    providerName: "Duffel",
    dataKind: o.live_mode ? "live" : "test",
    origin,
    destination,
    returnOrigin,
    returnDestination,
    departDate: ctx.depart,
    returnDate: ctx.ret,
    priceTotal: Number(o.total_amount),
    priceIsEstimate: false,
    currency: o.total_currency,
    adults: ctx.input.adults,
    cabin: ctx.input.cabin,
    stops: Math.max(0, ...o.slices.map((s) => s.segments.length - 1)),
    durationMinutes: durations.every((d) => d != null) ? durations.reduce((a, b) => a! + b!, 0) : undefined,
    carrier: o.owner?.name,
    fetchedAt: ctx.fetchedAt,
    bookingUrl: "",
    bookingLabel: "Airline checkout unavailable",
  };
}

export const duffelProvider: FlightProvider = {
  id: "duffel",
  name: "Duffel",
  kind: "live",
  supportsAnywhere: false,
  economyOnly: false,
  configured: () => !!process.env.DUFFEL_ACCESS_TOKEN &&
    (process.env.DUFFEL_ACCESS_TOKEN.startsWith("duffel_test_") || process.env.DUFFEL_LIVE_SEARCH === "1"),
  cacheScope: () => process.env.DUFFEL_ACCESS_TOKEN?.startsWith("duffel_test_") ? "sandbox" : "live",

  async search(input, signal) {
    const token = process.env.DUFFEL_ACCESS_TOKEN!;
    const destinations = input.destinations.filter((d) => d !== "ANY");
    const pairs = datePairs(input, Math.max(1, Math.floor(DUFFEL_MAX_REQUESTS / destinations.length)));
    const jobs = destinations.flatMap((destination) => pairs.map((p) => ({ destination, ...p })));
    const results = await Promise.allSettled(
      jobs.slice(0, DUFFEL_MAX_REQUESTS).map(async ({ destination, depart, ret }) => {
        const slices = [{ origin: input.origin, destination, departure_date: depart }];
        if (ret) slices.push({ origin: destination, destination: input.origin, departure_date: ret });
        const res = await providerFetch(
          "https://api.duffel.com/air/offer_requests?return_offers=true&supplier_timeout=10000",
          {
            method: "POST",
            signal,
            headers: {
              Authorization: `Bearer ${token}`,
              "Duffel-Version": "v2",
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({
              data: {
                slices,
                passengers: Array.from({ length: input.adults }, () => ({ type: "adult" })),
                cabin_class: input.cabin,
                ...(input.directOnly ? { max_connections: 0 } : {}),
              },
            }),
          },
          "Duffel",
        );
        const body = (await res.json()) as { data?: { offers?: DuffelOffer[] } };
        const fetchedAt = new Date().toISOString();
        return (body.data?.offers ?? [])
          .sort((a, b) => Number(a.total_amount) - Number(b.total_amount))
          .slice(0, 20)
          .map((o) => mapDuffelOffer(o, { origin: input.origin, destination, depart, ret, input, fetchedAt }));
      }),
    );
    const ok = results.filter((r) => r.status === "fulfilled").flatMap((r) => r.value);
    // Every sub-request failed: surface the first real error instead of "no results".
    if (!ok.length) {
      const failed = results.find((r) => r.status === "rejected");
      if (failed) throw failed.reason;
    }
    return ok;
  },
};

/** Re-fetch the exact supplier offer. Retrieving it creates no order. */
export async function refreshDuffelTotal(deal: Deal): Promise<string> {
  const token = process.env.DUFFEL_ACCESS_TOKEN;
  if (!token || deal.provider !== "duffel" || !/^duffel:off_[A-Za-z0-9_-]+$/.test(deal.id)) {
    throw new Error("Offer unavailable");
  }
  const id = deal.id.slice("duffel:".length);
  const response = await providerFetch(
    "https://api.duffel.com/air/offers/" + encodeURIComponent(id),
    {
      signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${token}`, "Duffel-Version": "v2", Accept: "application/json" },
    },
    "Duffel",
  );
  const { data } = await response.json();
  if (data?.id !== id || data.live_mode !== (deal.dataKind === "live") ||
      !(Date.parse(data.expires_at) > Date.now()) || data.passengers?.length !== deal.adults ||
      !/^[A-Z]{3}$/.test(data.total_currency) || typeof data.total_amount !== "string" ||
      !/^\d+(\.\d+)?$/.test(data.total_amount)) throw new Error("Offer no longer valid");
  const latest = Number(data.total_amount);
  if (!Number.isFinite(latest)) throw new Error("Invalid price");
  const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: data.total_currency }).format(latest);
  const changed = data.total_currency !== deal.currency || latest !== deal.priceTotal;
  const source = data.live_mode ? "Supplier" : "Sandbox";
  return `${source} total ${changed ? "changed to" : "confirmed at"} ${amount} for ${deal.adults} traveller(s). Airline checkout unavailable.`;
}
