import "server-only";
import { headers } from "next/headers";
import { getSession } from "@/lib/auth/session";

/**
 * Client address for rate limiting. Set TRUSTED_IP_HEADER to the header your host overwrites with the real address
 * (e.g. "x-real-ip", "cf-connecting-ip", "x-vercel-forwarded-for"). Otherwise the LAST x-forwarded-for entry is used:
 * proxies append the address they saw, so earlier entries are whatever the client sent and can be forged.
 * shortcut: with no proxy in front at all, x-forwarded-for is entirely client-controlled; production must run behind one.
 */
export function clientIp(h: Pick<Headers, "get">, env: Record<string, string | undefined> = process.env): string {
  const trusted = env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (trusted) return h.get(trusted)?.split(",")[0]?.trim() || "unknown";
  const chain = h.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return chain?.at(-1) || h.get("x-real-ip")?.trim() || "local";
}

/** Rate-limit identity: the signed-in user when there is one, else the client address. */
export async function visitorKey(): Promise<string> {
  const s = await getSession();
  return s ? `u:${s.user.id}` : `ip:${clientIp(await headers())}`;
}
