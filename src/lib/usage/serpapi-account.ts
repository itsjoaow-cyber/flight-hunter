import "server-only";

export interface SerpAccount {
  plan?: string;
  searchesPerMonth?: number;
  thisMonthUsage?: number;
  planSearchesLeft?: number;
  totalSearchesLeft?: number;
  thisHourSearches?: number;
  hourlyLimit?: number;
}

const TTL_MS = 10 * 60_000;
const g = globalThis as unknown as { __fhSerpAccount?: { at: number; value: Promise<SerpAccount | { error: string }> } };
const num = (v: unknown) => (typeof v === "number" ? v : undefined);

/** SerpApi's own quota view. account.json does not consume searches; cached for 10 minutes. */
export function serpAccount(): Promise<SerpAccount | { error: string }> | undefined {
  const key = process.env.SERPAPI_API_KEY;
  if (!key) return undefined;
  const hit = g.__fhSerpAccount;
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = fetch(`https://serpapi.com/account.json?api_key=${encodeURIComponent(key)}`, { cache: "no-store", signal: AbortSignal.timeout(8000) })
    .then(async (res) => {
      if (!res.ok) return { error: `SerpApi account check failed (HTTP ${res.status})` };
      const b = (await res.json()) as Record<string, unknown>;
      return {
        plan: typeof b.plan_name === "string" ? b.plan_name : undefined,
        searchesPerMonth: num(b.searches_per_month),
        thisMonthUsage: num(b.this_month_usage),
        planSearchesLeft: num(b.plan_searches_left),
        totalSearchesLeft: num(b.total_searches_left),
        thisHourSearches: num(b.this_hour_searches),
        hourlyLimit: num(b.account_rate_limit_per_hour),
      };
    })
    .catch(() => ({ error: "SerpApi account check could not be reached" }));
  g.__fhSerpAccount = { at: Date.now(), value };
  return value;
}
