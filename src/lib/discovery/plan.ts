import type { DiscoveryConfig } from "./config";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The run's idempotency slot: UTC date and hour, e.g. "2026-12-07T06". */
export const slotOf = (now: Date) => now.toISOString().slice(0, 13);

/** Rotation number: floor(hours since the Unix epoch / 6), so each 6-hour run takes the next slice. */
export const slotNumber = (now: Date) => Math.floor(now.getTime() / HOUR / 6);

export interface PlannedRequest {
  origin: string;
  destination: string;
  /** "YYYY-MM" departure month. */
  month: string;
}

/** Months to query: starting with the month of the earliest allowed departure (today + 7 days). */
export function plannedMonths(now: Date, count: number): string[] {
  const first = new Date(now.getTime() + 7 * DAY);
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1)).toISOString().slice(0, 7));
  return out;
}

/**
 * Every (origin, destination, month) request, in a fixed order, and this run's slice of it: `tpRequestsPerRun`
 * requests starting at `slotNumber × tpRequestsPerRun` (wrapping), so consecutive runs rotate through the whole list.
 */
export function planRequests(cfg: DiscoveryConfig, now: Date): PlannedRequest[] {
  const all: PlannedRequest[] = [];
  for (const origin of cfg.origins)
    for (const destination of cfg.destinations)
      for (const month of plannedMonths(now, cfg.monthsAhead)) all.push({ origin, destination, month });
  const k = Math.min(cfg.tpRequestsPerRun, all.length);
  if (!k) return [];
  const start = (slotNumber(now) * k) % all.length;
  return Array.from({ length: k }, (_, i) => all[(start + i) % all.length]);
}
