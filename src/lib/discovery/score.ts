import type { DiscoveryConfig } from "./config";
import type { Candidate, CohortSignal, HistorySignal, HistorySnapshot, Snapshot } from "./model";

/** Distinct UTC days the baseline must span. Fixed by design (docs/discovery-engine.md §3). */
export const MIN_HISTORY_DAYS = 5;
export const HISTORY_WINDOW_DAYS = 60;
export const COHORT_MIN_DATES = 5;
/** Same threshold as annotateNotable (15%). */
export const COHORT_THRESHOLD = 0.15;

export function nightsBucket(nights: number): string | null {
  if (nights >= 3 && nights <= 5) return "3-5";
  if (nights >= 6 && nights <= 9) return "6-9";
  if (nights >= 10 && nights <= 14) return "10-14";
  if (nights >= 15 && nights <= 21) return "15-21";
  return null;
}

type Scoped = Pick<Snapshot, "origin" | "destination" | "departDate" | "nights" | "adults" | "cabin" | "currency" | "market" | "priceCoverage" | "connectionScope">;

/**
 * Comparable scope: route, round trip, departure month, nights bucket, party, cabin, currency, market, cached data,
 * price coverage and connection scope. Prices are compared only inside one scope, never across.
 */
export function scopeKey(s: Scoped): string | null {
  const bucket = nightsBucket(s.nights);
  if (!bucket) return null;
  return [s.origin, s.destination, "rt", s.departDate.slice(0, 7), bucket, s.adults, s.cabin, s.currency, s.market, "cached", s.priceCoverage, s.connectionScope].join("|");
}

/** One deal per scope and exact date pair. */
export const dealKey = (scope: string, s: Pick<Snapshot, "departDate" | "returnDate">) => `${scope}|${s.departDate}|${s.returnDate}`;

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * The baseline for one scope: the cheapest cached price per (date pair, UTC fetch day) over the last 60 days,
 * excluding the current run, so one busy day or this run's own rows cannot move it.
 */
export function collapseHistory(history: HistorySnapshot[], scope: string, opts: { excludeRunId: string; now: Date }): { points: number[]; days: number } {
  const since = opts.now.getTime() - HISTORY_WINDOW_DAYS * 86_400_000;
  const best = new Map<string, number>();
  const days = new Set<string>();
  for (const h of history) {
    if (h.runId === opts.excludeRunId || Date.parse(h.fetchedAt) < since || scopeKey(h) !== scope) continue;
    const day = h.fetchedAt.slice(0, 10);
    const k = `${h.departDate}|${h.returnDate}|${day}`;
    const cur = best.get(k);
    if (cur === undefined || h.price < cur) best.set(k, h.price);
    days.add(day);
  }
  return { points: [...best.values()], days: days.size };
}

/** S1: enough history (points and distinct days) and the cached price at least `dropPct` below its median. */
export function historySignal(price: number, base: { points: number[]; days: number }, cfg: Pick<DiscoveryConfig, "minHistory" | "dropPct">): HistorySignal | null {
  if (base.points.length < cfg.minHistory || base.days < MIN_HISTORY_DAYS) return null;
  const m = median(base.points);
  if (!(price <= m * (1 - cfg.dropPct / 100))) return null;
  return { points: base.points.length, days: base.days, median: Math.round(m * 100) / 100, percentBelow: Math.floor(((m - price) / m) * 100) };
}

/** Cheapest snapshot per exact date pair in one scope of one response. */
function cheapestPerDates(rows: Snapshot[]): Snapshot[] {
  const best = new Map<string, Snapshot>();
  for (const r of rows) {
    const k = `${r.departDate}|${r.returnDate}`;
    const cur = best.get(k);
    if (!cur || r.price < cur.price) best.set(k, r);
  }
  return [...best.values()];
}

/**
 * Candidates: nonstop rows that pass S1 (history) and S3 (same-response cohort), ranked by S1 percent below.
 * A truncated response gives no cohort signal. Connecting rows never qualify: Travelpayouts cannot prove protection.
 */
export function scoreCandidates(
  current: Snapshot[],
  history: HistorySnapshot[],
  ctx: { cfg: Pick<DiscoveryConfig, "minHistory" | "dropPct">; runId: string; now: Date; truncated: ReadonlySet<number> },
): Candidate[] {
  const groups = new Map<string, Snapshot[]>();
  for (const s of current) {
    if (s.connectionScope !== "nonstop" || s.stops !== 0) continue;
    const scope = scopeKey(s);
    if (!scope || ctx.truncated.has(s.responseId)) continue;
    const k = `${s.responseId}#${scope}`;
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  const out: Candidate[] = [];
  const baselines = new Map<string, { points: number[]; days: number }>();
  for (const rows of groups.values()) {
    const perDates = cheapestPerDates(rows);
    if (perDates.length < COHORT_MIN_DATES) continue;
    const cohortMedian = median(perDates.map((r) => r.price));
    const scope = scopeKey(perDates[0])!;
    const base = baselines.get(scope) ?? collapseHistory(history, scope, { excludeRunId: ctx.runId, now: ctx.now });
    baselines.set(scope, base);
    for (const s of perDates) {
      if (!(s.price <= cohortMedian * (1 - COHORT_THRESHOLD))) continue;
      const h = historySignal(s.price, base, ctx.cfg);
      if (!h) continue;
      const cohort: CohortSignal = { dates: perDates.length, median: Math.round(cohortMedian * 100) / 100 };
      out.push({ snapshot: s, scope, dealKey: dealKey(scope, s), history: h, cohort });
    }
  }
  // One candidate per deal key (the cheapest), best first.
  const unique = new Map<string, Candidate>();
  for (const c of out) {
    const cur = unique.get(c.dealKey);
    if (!cur || c.snapshot.price < cur.snapshot.price) unique.set(c.dealKey, c);
  }
  return [...unique.values()].sort((a, b) => b.history.percentBelow - a.history.percentBelow || a.snapshot.price - b.snapshot.price);
}
