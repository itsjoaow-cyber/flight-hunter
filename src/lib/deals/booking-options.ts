import type { BookingOption } from "@/lib/providers/serpapi";

function policyCoverage(options: BookingOption[], field: "baggage" | "terms") {
  const policies = options.map(option =>
    option[field].map(line => line.trim().toLowerCase().replace(/\s+/g, " ")).filter(Boolean).sort()
  ).filter(lines => lines.length > 0);
  const distinct = new Set(policies.map(lines => JSON.stringify(lines)));
  return { confirmed: policies.length, comparable: policies.length === options.length && distinct.size === 1 };
}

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

  const baggage = policyCoverage(online, "baggage");
  const terms = policyCoverage(online, "terms");

  return {
    online,
    offline,
    agencies,
    lowestComparable: baggage.comparable && terms.comparable ? online[0] : undefined,
    coverage: {
      onlineFares: online.length,
      airlineSellers: new Set(online.map((option) => option.seller)).size,
      baggageConfirmed: baggage.confirmed,
      termsConfirmed: terms.confirmed,
      baggageComparable: baggage.comparable,
    },
  };
}
