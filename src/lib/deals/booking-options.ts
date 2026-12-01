import type { BookingOption } from "@/lib/providers/serpapi";

const baggageKey = (option: BookingOption) =>
  option.baggage.map((line) => line.trim().toLowerCase().replace(/\s+/g, " ")).sort().join("|");

/**
 * Only online airline handoffs participate in price comparison. A lowest comparable fare exists
 * only when every online option reports the same baggage policy; otherwise base prices are sorted
 * for display but never described as the cheapest all-in choice.
 */
export function groupBookingOptions(options: BookingOption[]) {
  const online: BookingOption[] = [];
  const offline: BookingOption[] = [];
  const agencies: BookingOption[] = [];
  for (const option of options) {
    if (!option.airline) agencies.push(option);
    else if (option.handoffToken) online.push(option);
    else offline.push(option);
  }
  for (const group of [online, offline, agencies]) group.sort((a, b) => a.price - b.price);

  const baggageConfirmed = online.filter((option) => option.baggage.length > 0).length;
  const termsConfirmed = online.filter((option) => option.terms.length > 0).length;
  const baggagePolicies = new Set(online.filter((option) => option.baggage.length > 0).map(baggageKey));
  const baggageComparable = online.length > 0 && baggageConfirmed === online.length && baggagePolicies.size === 1;

  return {
    online,
    offline,
    agencies,
    lowestComparable: baggageComparable ? online[0] : undefined,
    coverage: {
      onlineFares: online.length,
      airlineSellers: new Set(online.map((option) => option.seller)).size,
      baggageConfirmed,
      termsConfirmed,
      baggageComparable,
    },
  };
}
