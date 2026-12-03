import { DATA_KIND_ORDER, PRICE_COVERAGE_ORDER, priceCoverageOf } from "@/lib/deals/compare";
import { searchToParams } from "@/lib/search/schema";
import type { DataStore } from "@/lib/store/types";
import type { Deal, PriceAlert, PriceCoverage, PriceNotification, PriceObservation, SavedSearch, SearchInput } from "@/lib/types";

/** Alerts checked more recently than this are skipped by "Check all" (protects the flight data quota). */
export const RECHECK_AFTER_MS = 6 * 60 * 60_000;
export const MAX_CHECKS_PER_CLICK = 3;

/** Only bookable or provider-observed prices count as real moves; sandbox and sample prices never do. */
export const isRealKind = (kind: PriceObservation["dataKind"]) => kind === "live" || kind === "cached";

/** Missing coverage on legacy records is never promoted to a stronger claim. */
export const trackingCoverage = (item: { priceCoverage?: PriceCoverage }): PriceCoverage => item.priceCoverage ?? "unknown";

/**
 * Chooses one honest comparison scope before looking at numeric prices: all-in before fare-only before unknown,
 * then live before cached/test/sample inside that scope. A cheaper amount from weaker evidence never wins silently.
 */
export function cheapest(deals: Deal[], currency: string): Deal | null {
  const inCurrency = deals.filter((d) => d.currency === currency);
  for (const coverage of PRICE_COVERAGE_ORDER) {
    const sameScope = inCurrency.filter((d) => priceCoverageOf(d) === coverage);
    if (!sameScope.length) continue;
    for (const kind of DATA_KIND_ORDER) {
      const comparable = sameScope.filter((d) => d.dataKind === kind);
      if (comparable.length) return comparable.reduce((a, b) => (b.priceTotal < a.priceTotal ? b : a));
    }
  }
  return null;
}

/** Sandbox fares never notify; sample fares do only so demo mode shows the feature (they are labelled sample). */
export const mayNotify = (kind: PriceObservation["dataKind"]) => isRealKind(kind) || kind === "sample";
const DUPLICATE_WINDOW_MS = 30 * 60_000;

export interface HistorySummary {
  latest: PriceObservation;
  /** Observations comparable with the latest (same currency, data kind and price coverage), newest first. */
  series: PriceObservation[];
  /** latest - previous comparable check; null on the first comparable check. */
  change: number | null;
  lowest: number;
  /** False for sample/sandbox data: never present its change as a real price drop. */
  real: boolean;
}

/** `obs` newest first. Compares only observations with the latest's currency, data kind and price coverage. */
export function summarizeHistory(obs: PriceObservation[]): HistorySummary | null {
  const latest = obs[0];
  if (!latest) return null;
  const coverage = trackingCoverage(latest);
  const series =
    coverage === "unknown"
      ? [latest]
      : obs.filter((o) => o.currency === latest.currency && o.dataKind === latest.dataKind && trackingCoverage(o) === coverage);
  const previous = series[1];
  return {
    latest,
    series,
    change: previous ? Math.round((latest.priceTotal - previous.priceTotal) * 100) / 100 : null,
    lowest: Math.min(...series.map((o) => o.priceTotal)),
    real: isRealKind(latest.dataKind) && coverage !== "unknown",
  };
}

/**
 * Notify when the fare is at or below target and either lower than the last notified fare of the same
 * currency and kind, or the price went back above target since that notification (a fresh drop).
 */
export function shouldNotify(
  maxPrice: number,
  obs: Pick<PriceObservation, "priceTotal" | "currency" | "dataKind" | "priceCoverage">,
  previous: PriceNotification[],
  history: Pick<PriceObservation, "priceTotal" | "currency" | "dataKind" | "priceCoverage" | "observedAt">[] = [],
): boolean {
  const coverage = trackingCoverage(obs);
  if (coverage === "unknown" || obs.priceTotal > maxPrice || !mayNotify(obs.dataKind)) return false;
  const last = previous.find((n) => n.currency === obs.currency && n.dataKind === obs.dataKind && trackingCoverage(n) === coverage);
  if (!last || obs.priceTotal < last.priceTotal) return true;
  return history.some(
    (h) =>
      h.currency === obs.currency &&
      h.dataKind === obs.dataKind &&
      trackingCoverage(h) === coverage &&
      h.observedAt > last.createdAt &&
      h.priceTotal > maxPrice,
  );
}

/** Which alerts "Check all" may run now: least recently checked first, capped per click. */
export function pickDue<T extends Pick<PriceAlert, "lastCheckedAt">>(alerts: T[], now = Date.now(), max = MAX_CHECKS_PER_CLICK) {
  const stale = alerts.filter((a) => !a.lastCheckedAt || now - Date.parse(a.lastCheckedAt) >= RECHECK_AFTER_MS);
  stale.sort((a, b) => (a.lastCheckedAt ? Date.parse(a.lastCheckedAt) : 0) - (b.lastCheckedAt ? Date.parse(b.lastCheckedAt) : 0));
  return { due: stale.slice(0, max), recent: alerts.length - stale.length, waiting: Math.max(0, stale.length - max) };
}

type Target = { kind: "alert"; alert: PriceAlert } | { kind: "search"; search: SavedSearch };

/**
 * Records one check of an alert or saved search: updates the alert, logs the cheapest fare in the
 * target's currency, and creates a notification when an alert's target is newly beaten.
 */
export async function recordCheck(store: DataStore, target: Target, deals: Deal[]) {
  const item = target.kind === "alert" ? target.alert : target.search;
  const best = cheapest(deals, item.params.currency);
  if (target.kind === "alert") await store.recordAlertCheck(item.id, best?.priceTotal ?? null, best ? priceCoverageOf(best) : undefined);
  if (!best) return { best: null, notified: false };
  const history = await store.listObservations(item.id, 30);
  const coverage = priceCoverageOf(best);
  const prev = history.find(
    (o) => o.currency === best.currency && o.dataKind === best.dataKind && trackingCoverage(o) === coverage,
  );
  // Reloads and cached results would otherwise log the same comparable price again and again.
  if (
    prev &&
    prev.priceTotal === best.priceTotal &&
    Date.now() - Date.parse(prev.observedAt) < DUPLICATE_WINDOW_MS
  )
    return { best, notified: false };
  const obs = await store.recordObservation({
    targetType: target.kind,
    targetId: item.id,
    priceTotal: best.priceTotal,
    currency: best.currency,
    dataKind: best.dataKind,
    priceCoverage: priceCoverageOf(best),
    provider: best.provider,
    adults: best.adults,
    departDate: best.departDate,
    returnDate: best.returnDate ?? null,
  });
  let notified = false;
  // shortcut: two concurrent checks of one alert could both notify; add a unique constraint if that shows up.
  if (target.kind === "alert" && shouldNotify(target.alert.maxPrice, obs, await store.listNotifications(item.id), history)) {
    await store.createNotification({
      alertId: item.id,
      priceTotal: obs.priceTotal,
      currency: obs.currency,
      dataKind: obs.dataKind,
      priceCoverage: trackingCoverage(obs),
    });
    notified = true;
  }
  return { best, notified };
}

const searchKey = (p: SearchInput) => searchToParams({ ...p, compareMarket: undefined }).toString();

/** After a signed-in search, records it against the user's saved searches/alerts with identical parameters. */
export async function recordMatchingChecks(store: DataStore, input: SearchInput, deals: Deal[]) {
  const key = searchKey(input);
  const [searches, alerts] = await Promise.all([store.listSearches(), store.listAlerts()]);
  for (const search of searches) if (searchKey(search.params) === key) await recordCheck(store, { kind: "search", search }, deals);
  for (const alert of alerts) if (searchKey(alert.params) === key) await recordCheck(store, { kind: "alert", alert }, deals);
}
