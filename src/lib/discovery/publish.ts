import type { Candidate, DealUpsert, VerifyOutcome } from "./model";
import { decideExceptional } from "./verify";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A deal disappears 72 hours after it was first seen unless a later run sees it again. */
export const DEAL_MAX_AGE_MS = 72 * HOUR;
/** And at least 3 days before departure. */
export const DEPARTURE_CUTOFF_MS = 3 * DAY;

/** The earliest of: the provider's own expiry, departure − 3 days, first seen + 72 hours. */
export function dealExpiry(c: Candidate, firstSeenAt: Date): Date {
  const limits = [Date.parse(c.snapshot.departDate) - DEPARTURE_CUTOFF_MS, firstSeenAt.getTime() + DEAL_MAX_AGE_MS];
  if (c.snapshot.providerExpiresAt) limits.push(Date.parse(c.snapshot.providerExpiresAt));
  return new Date(Math.min(...limits));
}

/**
 * The `discovery_deals` row for one candidate after verification. Cached and live prices stay in separate columns.
 * - verified: published (exceptional only per decideExceptional).
 * - stale or not found: stored unpublished, so the card never shows a price we know is gone.
 * - unverified (no verification budget, or verification stopped): published as cached only when `allowCached`.
 */
export function buildDealRow(c: Candidate, outcome: VerifyOutcome, ctx: { now: Date; firstSeenAt?: Date; runId: string; allowCached: boolean }): DealUpsert {
  const s = c.snapshot;
  const live = outcome.kind === "verified" || outcome.kind === "stale" ? outcome.live : undefined;
  const verified = outcome.kind === "verified";
  const { exceptional, liveRule } = decideExceptional(outcome, c);
  const status: DealUpsert["status"] = verified ? "verified" : outcome.kind === "unverified" ? "cached" : "stale";
  return {
    scope_key: c.dealKey,
    origin: s.origin, destination: s.destination, depart_date: s.departDate, return_date: s.returnDate,
    adults: s.adults, cabin: s.cabin, currency: s.currency, market: s.market, stops: s.stops, carrier: s.carrier ?? null,
    cached_price: s.price, cached_fetched_at: s.fetchedAt, cached_price_coverage: s.priceCoverage, cached_booking_url: s.bookingUrl,
    // A stale live price is not kept: only a verified row carries live columns.
    live_price: verified && live ? live.price : null,
    live_price_is_estimate: verified && live ? live.isEstimate : null,
    live_checked_at: verified && live ? live.checkedAt : null,
    live_price_coverage: verified && live ? live.priceCoverage : null,
    google_price_level: verified ? (live?.insights?.level ?? null) : null,
    google_typical_low: verified ? (live?.insights?.typicalLow ?? null) : null,
    google_typical_high: verified ? (live?.insights?.typicalHigh ?? null) : null,
    history_points: c.history.points, history_days: c.history.days, history_median: c.history.median, cached_percent_below: c.history.percentBelow,
    live_rule: liveRule,
    status,
    exceptional,
    published: verified || (status === "cached" && ctx.allowCached),
    updated_at: ctx.now.toISOString(),
    expires_at: dealExpiry(c, ctx.firstSeenAt ?? ctx.now).toISOString(),
    run_id: ctx.runId,
  };
}
