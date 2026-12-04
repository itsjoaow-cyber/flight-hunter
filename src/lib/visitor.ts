import "server-only";
import { headers } from "next/headers";
import { getSession } from "@/lib/auth/session";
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
