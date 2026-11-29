/**
 * Fixed-window limiter keyed by user or IP.
 * shortcut: in-memory per server instance; on multi-instance/serverless deploys use a shared store (e.g. Upstash, Postgres) instead.
 */
const g = globalThis as unknown as { __fhRate?: Map<string, { start: number; count: number }> };
const buckets = (g.__fhRate ??= new Map());

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): { ok: boolean; retryAfterS: number } {
  const b = buckets.get(key);
  if (!b || now - b.start >= windowMs) {
    buckets.set(key, { start: now, count: 1 });
    if (buckets.size > 10_000) for (const [k, v] of buckets) if (now - v.start >= windowMs) buckets.delete(k);
    return { ok: true, retryAfterS: 0 };
  }
  b.count++;
  return b.count <= limit ? { ok: true, retryAfterS: 0 } : { ok: false, retryAfterS: Math.ceil((b.start + windowMs - now) / 1000) };
}
