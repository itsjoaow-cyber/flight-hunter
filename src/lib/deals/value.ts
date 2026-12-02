import type { Deal } from "@/lib/types";
import { groupComparable } from "./compare";

/**
 * Rule-of-thumb weights for "Best value", in each fare's own currency, for the whole party.
 * These are assumptions, not facts about what anyone's time is worth; they only order results.
 */
export const VALUE_PER_EXTRA_HOUR = 25;
export const VALUE_PER_STOP = 40;
/** The weights are dollar-sized; in currencies like JPY they would mean nothing, so the sort is offered only here. */
export const VALUE_CURRENCIES = new Set(["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "CHF"]);

/**
 * Score per deal id (lower is better): price + 25 per hour slower than the fastest fare in the same
 * comparable group (same data kind + currency) + 40 per stop. Fares without a duration score on price only.
 * Never a savings claim: scores are only for ordering.
 */
export function valueScores(deals: Deal[]): Map<string, number> {
  const scores = new Map<string, number>();
  for (const group of groupComparable(deals.map((deal) => ({ deal })), () => 0)) {
    const timed = group.items.map((i) => i.deal.durationMinutes).filter((m): m is number => m != null);
    const fastest = Math.min(...timed);
    for (const { deal: d } of group.items)
      scores.set(
        d.id,
        d.priceTotal + VALUE_PER_STOP * d.stops + (d.durationMinutes == null ? 0 : (VALUE_PER_EXTRA_HOUR * (d.durationMinutes - fastest)) / 60),
      );
  }
  return scores;
}
