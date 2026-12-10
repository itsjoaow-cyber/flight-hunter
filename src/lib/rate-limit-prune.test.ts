import { describe, expect, it } from "vitest";
import { rateLimitLocal } from "./rate-limit";

const HOUR = 3_600_000;
const MINUTE = 60_000;

describe("rateLimitLocal pruning", () => {
  it("pruning by a short-window caller never resets a longer-window bucket", () => {
    const t0 = 1_000_000_000;
    // A site-wide hourly ceiling (like booking-check:all), filled to its limit.
    for (let i = 0; i < 3; i++) expect(rateLimitLocal("prune-test:hourly", 3, HOUR, t0).ok).toBe(true);
    expect(rateLimitLocal("prune-test:hourly", 3, HOUR, t0).ok).toBe(false);

    // Two minutes later, more than 10k distinct 60 s buckets force a prune.
    const t1 = t0 + 2 * MINUTE;
    for (let i = 0; i < 10_050; i++) rateLimitLocal(`prune-test:short:${i}`, 20, MINUTE, t1);

    // The hourly bucket is only 2 minutes old, well inside its own window: it must still refuse.
    const r = rateLimitLocal("prune-test:hourly", 3, HOUR, t1 + 1);
    expect(r.ok).toBe(false);
    expect(r.retryAfterS).toBeGreaterThan(50 * 60);
  });

  it("pruning still removes buckets whose own window has expired", () => {
    const t0 = 2_000_000_000;
    rateLimitLocal("prune-test2:old", 1, MINUTE, t0);
    expect(rateLimitLocal("prune-test2:old", 1, MINUTE, t0).ok).toBe(false);
    const t1 = t0 + 5 * MINUTE;
    for (let i = 0; i < 10_050; i++) rateLimitLocal(`prune-test2:short:${i}`, 20, HOUR, t1);
    // Expired by its own (1 min) window even though the pruning caller uses 1 h: the prune drops it, so memory stays bounded.
    const map = (globalThis as unknown as { __fhRate: Map<string, unknown> }).__fhRate;
    expect(map.has("prune-test2:old")).toBe(false);
    expect(rateLimitLocal("prune-test2:old", 1, MINUTE, t1).ok).toBe(true);
  });
});
