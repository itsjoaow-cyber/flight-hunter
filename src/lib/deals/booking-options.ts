import type { BookingOption } from "@/lib/providers/serpapi";

/** The online price comparison includes only airline sellers with a validated handoff. */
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
  return { online, offline, agencies };
}
