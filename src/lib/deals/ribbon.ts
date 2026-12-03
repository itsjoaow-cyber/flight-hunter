import { hasPriceEvidence, hasProtectedConnectionEvidence, priceCoverageOf } from "./compare";
import type { Deal } from "@/lib/types";

export interface PriceRibbonContext {
  sortByPrice: boolean;
  groupIndex: number;
  itemIndex: number;
  groupSize: number;
  shownCount: number;
  totalCount: number;
}

/**
 * A price ribbon is a trusted claim, not merely decoration. It belongs only on the
 * first numerically sorted item in the first comparable group when that fare has
 * both price and connection-protection evidence.
 */
export function priceRibbonFor(deal: Deal, context: PriceRibbonContext): string | undefined {
  if (
    !context.sortByPrice ||
    context.groupIndex !== 0 ||
    context.itemIndex !== 0 ||
    context.groupSize <= 1 ||
    !hasPriceEvidence(deal) ||
    !hasProtectedConnectionEvidence(deal) ||
    priceCoverageOf(deal) === "unknown"
  ) {
    return undefined;
  }
  const noun = priceCoverageOf(deal) === "all_in" ? "all-in total" : "fare price";
  return context.shownCount < context.totalCount ? `Lowest ${noun} of these results` : `Lowest ${noun} found`;
}
