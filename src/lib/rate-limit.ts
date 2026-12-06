import "server-only";
import { createHmac } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { secret } from "@/lib/auth/sign";
import { supabaseUrl } from "@/lib/env";

export interface RateResult {
  ok: boolean;
  retryAfterS: number;
}

/**
 * Fixed-window limiter keyed by user or IP.
 *
 * Shared: with SUPABASE_SERVICE_ROLE_KEY set, every hit is one atomic `rate_limit_hit` call
 * (supabase/migrations/20261204000000_rate_limits.sql), so all server instances share counters and the window
 * clock is the database's, not each instance's. Keys are HMAC'd with APP_SECRET, so the table holds no IPs or user ids.
 *
 * Local: otherwise (demo, tests, single instance) an in-memory Map per process. It is also the fallback when the
 * shared store errors or is slow, so a database outage degrades to per-instance limits, never to no limit at all.
 *
 * Fail closed: site-wide spend ceilings and security buckets pass `failClosed`. For them a per-instance fallback
 * would multiply the ceiling by the instance count, so when a configured shared store fails they refuse instead.
 * Without a configured shared store (local mode) they use the in-memory bucket like everything else.
 */
const g = globalThis as unknown as {
  __fhRate?: Map<string, { start: number; count: number; windowMs: number }>;
  __fhRateDb?: { client: SupabaseClient; key: string } | null;
  __fhRateWarned?: boolean;
};
const buckets = (g.__fhRate ??= new Map());

/** Upper bound on one shared-store call before falling back to the local bucket. */
const SHARED_TIMEOUT_MS = 1500;

export function rateLimitLocal(key: string, limit: number, windowMs: number, now = Date.now()): RateResult {
  const b = buckets.get(key);
  if (!b || now - b.start >= windowMs) {
    buckets.set(key, { start: now, count: 1, windowMs });
    // Each bucket expires by its own window: pruning by the caller's window would let a 60 s caller wipe hour-long ceilings.
    if (buckets.size > 10_000) for (const [k, v] of buckets) if (now - v.start >= (v.windowMs ?? windowMs)) buckets.delete(k);
    return { ok: true, retryAfterS: 0 };
  }
  b.count++;
  return b.count <= limit ? { ok: true, retryAfterS: 0 } : { ok: false, retryAfterS: Math.ceil((b.start + windowMs - now) / 1000) };
}

function sharedClient(): SupabaseClient | null {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = supabaseUrl();
  if (!serviceKey || !url) return null;
  // Both URL and key identify the client, so an environment change never reuses a client for the wrong project.
  const id = `${url}\n${serviceKey}`;
  if (g.__fhRateDb?.key !== id) {
    g.__fhRateDb = null; // if createClient throws, never keep the old project's client
    g.__fhRateDb = { key: id, client: createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) };
  }
  return g.__fhRateDb.client;
}

/** Stored key: the limiter name stays readable for operators; the identity part is an HMAC. */
export function sharedKey(key: string, appSecret = secret()): string {
  const i = key.indexOf(":");
  const name = i > 0 ? key.slice(0, i) : "k";
  return `${name.slice(0, 40)}:${createHmac("sha256", appSecret).update(`rate-limit:${key}`).digest("base64url")}`;
}

function warnOnce(err: unknown) {
  if (g.__fhRateWarned) return;
  g.__fhRateWarned = true;
  console.warn("[rate-limit] shared store unavailable; limiting per server instance:", err instanceof Error ? err.message : String(err));
}

/** Retry hint when a fail-closed bucket refuses because the shared store is unavailable. */
const FAIL_CLOSED_RETRY_S = 60;

export interface RateLimitOptions {
  /** Omitted = the configured shared store (if any); `null` = local only. */
  client?: SupabaseClient | null;
  /** Refuse (rather than fall back to the per-instance bucket) when a configured shared store fails. */
  failClosed?: boolean;
}

/**
 * The shared client is built inside the try, so a construction failure (bad URL, SDK init error) is handled like any
 * other shared-store failure instead of rejecting the request.
 */
export async function rateLimit(key: string, limit: number, windowMs: number, { client, failClosed = false }: RateLimitOptions = {}): Promise<RateResult> {
  try {
    const db = client === undefined ? sharedClient() : client;
    if (!db) return rateLimitLocal(key, limit, windowMs);
    const { data, error } = await db
      .rpc("rate_limit_hit", { p_key: sharedKey(key), p_window_ms: Math.round(windowMs) })
      .abortSignal(AbortSignal.timeout(SHARED_TIMEOUT_MS));
    if (error) throw new Error(error.message);
    const row = (Array.isArray(data) ? data[0] : data) as { hits?: unknown; retry_after_ms?: unknown } | null;
    const hits = Number(row?.hits);
    const retryMs = Number(row?.retry_after_ms);
    if (!Number.isFinite(hits) || hits < 1 || !Number.isFinite(retryMs)) throw new Error("unexpected rate_limit_hit response");
    g.__fhRateWarned = false;
    return hits <= limit ? { ok: true, retryAfterS: 0 } : { ok: false, retryAfterS: Math.max(1, Math.ceil(retryMs / 1000)) };
  } catch (err) {
    warnOnce(err);
    if (failClosed) return { ok: false, retryAfterS: Math.min(FAIL_CLOSED_RETRY_S, Math.max(1, Math.ceil(windowMs / 1000))) };
    return rateLimitLocal(key, limit, windowMs);
  }
}
