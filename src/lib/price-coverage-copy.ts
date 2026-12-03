import { formatMoney } from "@/lib/format";
import { trackingCoverage } from "@/lib/tracking";
import type { PriceNotification } from "@/lib/types";

export function notificationPriceMessage(
  notification: Pick<PriceNotification, "priceTotal" | "currency" | "priceCoverage">,
  target?: { maxPrice: number; currency: string },
): string {
  const coverage = trackingCoverage(notification);
  if (coverage === "unknown")
    return `${formatMoney(notification.priceTotal, notification.currency)} recorded · price coverage unconfirmed`;
  const scope = coverage === "all_in" ? "all-in total" : "fare price · bags may cost extra";
  return `${formatMoney(notification.priceTotal, notification.currency)} ${scope} found${target ? `, under your ${formatMoney(target.maxPrice, target.currency)} target` : ""}`;
}
