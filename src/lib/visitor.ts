import "server-only";
import { headers } from "next/headers";
import { getSession } from "@/lib/auth/session";
import { serpapiProvider } from "@/lib/providers/serpapi";
import { rateLimit } from "@/lib/rate-limit";

let warned = false;

/**
 * Client address for rate limiting.
 * - TRUSTED_IP_HEADER: the header your host overwrites with the real address (e.g. "cf-connecting-ip", "x-real-ip").
 * - Otherwise x-forwarded-for, counted from the right: each proxy appends the address it saw, so entries to the left of
 *   our own proxies are whatever the client sent. TRUSTED_PROXY_COUNT (default 1) is how many proxies sit in front of us
 *   (e.g. 2 for Cloudflare → nginx), so the client address is that many entries from the end.
 * shortcut: with no proxy in front at all, x-forwarded-for is entirely client-controlled; production must run behind one.
 */
export function clientIp(h: Pick<Headers, "get">, env: Record<string, string | undefined> = process.env): string {
  const trusted = env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (trusted) {
    const v = h.get(trusted)?.split(",")[0]?.trim();
    if (v) return v;
    // A misnamed header must not put every visitor into one shared bucket.
    if (!warned) console.warn(`[rate-limit] TRUSTED_IP_HEADER "${trusted}" is missing from requests; falling back to x-forwarded-for`);
    warned = true;
  }
  const chain = h.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  const hops = Math.min(5, Math.max(1, Math.floor(Number(env.TRUSTED_PROXY_COUNT) || 1)));
  return chain.at(-hops) ?? chain[0] ?? h.get("x-real-ip")?.trim() ?? "local";
}

/** Rate-limit identity: the signed-in user when there is one, else the client address. */
export async function visitorKey(): Promise<string> {
  const s = await getSession();
  return s ? `u:${s.user.id}` : `ip:${clientIp(await headers())}`;
}

/**
 * Applies a limit to the client address AND, when signed in, to the user: signing in (or switching accounts) never
 * buys a fresh bucket, and one shared account can't lock out other addresses beyond its own bucket.
 */
export async function limitVisitor(name: string, limit: number, windowMs: number): Promise<{ ok: boolean; retryAfterS: number }> {
  const s = await getSession();
  const keys = [`ip:${clientIp(await headers())}`, ...(s ? [`u:${s.user.id}`] : [])];
  const results = await Promise.all(keys.map((k) => rateLimit(`${name}:${k}`, limit, windowMs)));
  return results.find((r) => !r.ok) ?? { ok: true, retryAfterS: 0 };
}

/**
 * Defaults sized to SerpApi's default budget (20 requests/day, 4 kept for booking checks, so 16 for discovery) and its
 * cost of up to 2 requests per uncached search: one visitor can spend at most about 12 discovery requests a day, and
 * the whole site at most about 24 an hour. Cached repeats are free for the provider but still count here.
 */
export const SEARCH_VISITOR_DAILY_DEFAULT = 6;
export const SEARCH_SITE_HOURLY_DEFAULT = 12;
const DAY_MS = 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;

/** Empty or invalid = the default; 0 = this cap is off. */
function capFromEnv(name: string, fallback: number): number {
  const v = process.env[name]?.trim();
  if (!v) return fallback;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

/**
 * The daily and hourly caps are sized to SerpApi, the tightly quota-capped paid source, so they apply only when SerpApi
 * is configured. Duffel-only or Travelpayouts-only deployments (larger budgets) and demo/sample searches are not capped
 * here; their own request budgets in the usage ledger still apply.
 */
export function searchCapsApply(): boolean {
  return serpapiProvider.configured();
}

const wait = (s: number) => (s >= 5400 ? `${Math.round(s / 3600)} hours` : s >= 90 ? `${Math.round(s / 60)} minutes` : `${s} seconds`);

/**
 * Limits for the search page. Always: 20 searches per minute per visitor. When SerpApi is configured (searchCapsApply),
 * also a per-visitor cap per 24 hours (SEARCH_VISITOR_DAILY_LIMIT) and a site-wide hourly cap (SEARCH_SITE_HOURLY_LIMIT),
 * so one visitor can't spend the shared daily SerpApi budget. The site-wide cap fails closed like other spend ceilings.
 * Checks run in order (burst, daily, hourly) and stop at the first refusal. A burst refusal uses no daily allowance, but
 * each check counts its hit before the next runs: a search refused by the hourly cap has still used one of the
 * visitor's daily searches. That order is kept on purpose: it errs towards fewer provider requests, never more.
 */
export async function limitSearch(): Promise<{ ok: boolean; retryAfterS: number; message?: string }> {
  const burst = await limitVisitor("search", 20, 60_000);
  if (!burst.ok) return { ...burst, message: `You're searching very quickly. Please wait ${burst.retryAfterS}s and try again.` };
  if (!searchCapsApply()) return burst;
  const daily = capFromEnv("SEARCH_VISITOR_DAILY_LIMIT", SEARCH_VISITOR_DAILY_DEFAULT);
  if (daily > 0) {
    const r = await limitVisitor("search-day", daily, DAY_MS);
    if (!r.ok) return { ...r, message: `You've reached the limit of live searches for the last 24 hours. Please try again in about ${wait(r.retryAfterS)}.` };
  }
  const hourly = capFromEnv("SEARCH_SITE_HOURLY_LIMIT", SEARCH_SITE_HOURLY_DEFAULT);
  if (hourly > 0) {
    const r = await rateLimit("search:all", hourly, HOUR_MS, { failClosed: true });
    if (!r.ok) return { ...r, message: `Live search is busy right now. Please try again in about ${wait(r.retryAfterS)}.` };
  }
  return { ok: true, retryAfterS: 0 };
}
