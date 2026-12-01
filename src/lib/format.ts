export function formatMoney(amount: number, currency: string, locale = "en"): string {
  // Never round a fare: show cents unless the amount is whole (618.68 must not display as 619).
  const digits = Number.isInteger(amount) ? 0 : 2;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount);
  } catch {
    // Unknown currency code from a provider: show it plainly rather than crash.
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/**
 * Average per traveller, rounded to cents, for display under an unchanged party total.
 * It is an average: suppliers may price travellers differently. Null for a single traveller.
 */
export function perTravellerAverage(total: number, travellers: number): number | null {
  if (!Number.isFinite(total) || !Number.isInteger(travellers) || travellers < 2) return null;
  return Math.round((total / travellers) * 100) / 100;
}

export function formatDuration(minutes?: number): string | null {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Parses ISO-8601 durations like "PT13H5M" or "P1DT2H" (Duffel) into minutes. */
export function isoDurationToMinutes(iso?: string | null): number | undefined {
  if (!iso) return undefined;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(iso);
  if (!m) return undefined;
  return (Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0);
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function formatDate(d: string): string {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** Fares older than this are flagged as stale in the UI. */
export const STALE_AFTER_MS = 30 * 60_000;

export function isStale(fetchedAt: string, observedAt?: string, now = Date.now()): boolean {
  return now - Date.parse(observedAt ?? fetchedAt) > STALE_AFTER_MS;
}
