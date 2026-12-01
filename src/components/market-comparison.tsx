import type { SearchOutcome } from "@/lib/providers";
import { formatMoney } from "@/lib/format";
import { MARKET_LABELS, type Deal, type Market } from "@/lib/types";
import { Notice } from "./ui";

/** Search-level summary of the same trip priced in two markets. Never names a cheapest fare: that needs the booking check. */
export function MarketComparison({ a, b, outcomeB, twins, onlyA, onlyB, currency }: {
  a: Market; b: Market; outcomeB: SearchOutcome; twins: Map<Deal, Deal>; onlyA: number; onlyB: number; currency: string;
}) {
  const [la, lb] = [MARKET_LABELS[a], MARKET_LABELS[b]];
  const failed = outcomeB.coverage.find((c) => c.id === "serpapi" && c.status !== "searched");
  const pairs = [...twins];
  const lowerB = pairs.filter(([x, y]) => y.priceTotal < x.priceTotal).length;
  const lowerA = pairs.filter(([x, y]) => x.priceTotal < y.priceTotal).length;
  const best = pairs.sort(([x1, y1], [x2, y2]) => (y1.priceTotal - x1.priceTotal) - (y2.priceTotal - x2.priceTotal))[0];
  return (
    <section aria-labelledby="mc-h" className="grid gap-2 rounded-2xl border border-line bg-surface p-4 text-sm" data-testid="market-comparison">
      <h2 id="mc-h" className="font-semibold">{la} vs {lb} market · {currency}</h2>
      {failed ? (
        <Notice tone="warning">{lb} market could not be checked ({failed.reason ?? failed.status}). Showing {la} results only.</Notice>
      ) : (
        <>
          <p>
            {pairs.length} identical itinerar{pairs.length === 1 ? "y" : "ies"} found in both markets: lower in {lb} for {lowerB}, lower in {la} for {lowerA}, same for {pairs.length - lowerA - lowerB}.
            {best && best[1].priceTotal !== best[0].priceTotal && (
              <> Largest difference: {best[0].flightNumbers?.join(" · ")} {la} {formatMoney(best[0].priceTotal, currency)} vs {lb} {formatMoney(best[1].priceTotal, currency)}.</>
            )}
          </p>
          <p className="text-muted">
            Missing coverage: {onlyA} itinerar{onlyA === 1 ? "y" : "ies"} only in {la} results, {onlyB} only in {lb} results (shown with a market label).
          </p>
        </>
      )}
      <p className="text-xs text-muted">
        Checked with Google Flights via SerpApi: one search per market, reused for 5 minutes. Prices are Google&apos;s totals for everyone travelling (round trips: its cheapest return for that outbound); return flights, baggage and fare terms are not compared here, so no fare is called cheapest. On a fare, use Check airline booking, then Compare with {lb} market, to compare the exact itinerary.
      </p>
    </section>
  );
}
