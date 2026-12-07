import "server-only";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";

/**
 * Persistent accounting of outbound provider requests. Every request that providerFetch makes
 * (or shares with an identical in-flight one) becomes one event. Budgets count only real requests.
 *
 * Storage: the `provider_usage` table through the service role when SUPABASE_SERVICE_ROLE_KEY is
 * set, otherwise append-only JSON lines in `.data/provider-usage.jsonl` (USAGE_DATA_DIR overrides
 * the folder). Under Vitest with no USAGE_DATA_DIR nothing is persisted.
 */
export interface UsageEvent {
  at: string;
  provider: string;
  /** e.g. "serpapi:google_flights" */
  kind: string;
  /** "ok", a ProviderErrorKind, or "budget" when we refused to send it. */
  outcome: string;
  /** Served by sharing an identical in-flight request: no extra provider call. */
  deduped: boolean;
  /** Credentials stripped and supplier references redacted (see redactForLog). */
  url: string;
}

const SECRET_PARAM = /^(api_?key|key|token|access_token|secret|password|signature)$/i;

/** True for query params that carry credentials (api_key, token, ...). */
export const isCredentialParam = (name: string) => SECRET_PARAM.test(name);

/** Removes credential query params so a URL is safe to log, display, or use as a dedupe key. */
export function stripCredentials(raw: string): string {
  try {
    const u = new URL(raw);
    for (const k of [...u.searchParams.keys()]) if (SECRET_PARAM.test(k)) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return "";
  }
}

// Supplier references (booking/departure tokens, offer ids): not credentials, but temporary handles to a priced trip.
const REFERENCE_PARAM = /(_token|_id_ref|^offer_id|^session)$/i;

/**
 * For logs and the admin view only: credentials removed and supplier references replaced by "[redacted]".
 * Deduplication keeps using stripCredentials, because different booking tokens are different requests.
 */
export function redactForLog(raw: string): string {
  const clean = stripCredentials(raw);
  if (!clean) return "";
  const u = new URL(clean);
  u.pathname = redactPath(u.pathname);
  for (const k of [...u.searchParams.keys()]) if (REFERENCE_PARAM.test(k)) u.searchParams.set(k, "[redacted]");
  return u.toString();
}

/** Supplier ids inside a path (Duffel "/air/offers/off_123") become a placeholder, so logs and per-kind counts don't carry them. */
export const redactPath = (p: string) => p.replace(/\/(off|orq|ord|sea)_[A-Za-z0-9_-]+/g, "/$1_[redacted]");

/**
 * Conservative ceilings so no configured provider is ever unbounded. SerpApi: the free plan (250/month).
 * Duffel: searching is free up to a search-to-book ratio, then billed; up to 6 requests per uncached search, so 150/day
 * is about 25 uncached searches. Travelpayouts: free cached-price API; up to 8 requests per search, so 400/day is about 50.
 * Override with <PROVIDER>_DAILY_BUDGET / <PROVIDER>_MONTHLY_BUDGET.
 */
const DEFAULT_BUDGETS: Record<string, { daily?: number; monthly?: number }> = {
  serpapi: { daily: 20, monthly: 230 },
  duffel: { daily: 150, monthly: 3000 },
  travelpayouts: { daily: 400, monthly: 8000 },
};

function envLimit(name: string, fallback?: number): number | undefined {
  const v = process.env[name];
  if (v === undefined || v.trim() === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

/** `<PROVIDER>_DAILY_BUDGET` / `<PROVIDER>_MONTHLY_BUDGET`, else the default; undefined means unlimited (no default and no env). */
export function budgetFor(provider: string): { daily?: number; monthly?: number } {
  const p = provider.toUpperCase();
  const d = DEFAULT_BUDGETS[provider] ?? {};
  return { daily: envLimit(`${p}_DAILY_BUDGET`, d.daily), monthly: envLimit(`${p}_MONTHLY_BUDGET`, d.monthly) };
}

/**
 * Requests kept back for booking checks (`<PROVIDER>_CHECKOUT_RESERVE`, SerpApi default 4): discovery (searches, Explore,
 * date grid, split checks) stops that many short of each budget, so a traveller about to book can still be re-checked.
 */
export function checkoutReserve(provider: string): number {
  return envLimit(`${provider.toUpperCase()}_CHECKOUT_RESERVE`, provider === "serpapi" ? 4 : 0) ?? 0;
}
/**
 * "discovery": a traveller's search. "checkout": a booking check, which may use the checkout reserve.
 * "background": the opt-in discovery engine (docs/discovery-engine.md). It never uses the reserve and also leaves
 * DISCOVERY_PROVIDER_HEADROOM_PCT of every budget to travellers.
 */
export type RequestPurpose = "discovery" | "checkout" | "background";

/** Share of each provider budget that background work never uses (`DISCOVERY_PROVIDER_HEADROOM_PCT`, default 50, clamped 0–100). */
export function backgroundHeadroomPct(): number {
  const v = process.env.DISCOVERY_PROVIDER_HEADROOM_PCT?.trim();
  const n = v ? Number(v) : 50;
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.floor(n))) : 50;
}

/**
 * The limit a request of this purpose may count up to. Checkout: the whole budget. Discovery: the budget minus the
 * checkout reserve, which never exceeds a quarter of the budget. Background: additionally minus the headroom.
 * Never negative, so the shared counter never sees a negative limit; 0 refuses every request.
 */
export function effectiveLimit(provider: string, limit: number, purpose: RequestPurpose): number {
  if (purpose === "checkout") return limit;
  const held = Math.min(checkoutReserve(provider), Math.floor(limit / 4));
  const headroom = purpose === "background" ? Math.floor((limit * backgroundHeadroomPct()) / 100) : 0;
  return Math.max(0, limit - held - headroom);
}

/** Counter key for the engine's own budget, separate from the provider budget: `bg_serpapi`, `bg_travelpayouts`. */
export const backgroundKey = (provider: string) => `bg_${provider}`;

/**
 * The engine's own daily/monthly budget per provider, never more than what the provider budget leaves it.
 * SerpApi: DISCOVERY_VERIFY_DAILY_LIMIT / _MONTHLY_LIMIT (default 0 = no live verification).
 * Travelpayouts: DISCOVERY_TP_DAILY_LIMIT / _MONTHLY_LIMIT (default 48 / 1000). Any other provider: 0 (refused).
 */
export function backgroundBudgetFor(provider: string): { daily: number; monthly: number } {
  if (provider === "serpapi") return { daily: envLimit("DISCOVERY_VERIFY_DAILY_LIMIT", 0)!, monthly: envLimit("DISCOVERY_VERIFY_MONTHLY_LIMIT", 0)! };
  if (provider === "travelpayouts") return { daily: envLimit("DISCOVERY_TP_DAILY_LIMIT", 48)!, monthly: envLimit("DISCOVERY_TP_MONTHLY_LIMIT", 1000)! };
  return { daily: 0, monthly: 0 };
}

export const utcDay = (d: Date) => d.toISOString().slice(0, 10);
export const utcMonth = (d: Date) => d.toISOString().slice(0, 7);
/** Real outbound requests: not shared, not refused by our own budget. */
const isSpend = (e: UsageEvent) => !e.deduped && e.outcome !== "budget";

const TABLE = "provider_usage";
type BudgetClient = Pick<ReturnType<typeof createClient>, "from" | "rpc">;
const RETAIN_DAYS = 40;
/** Upper bound on one shared budget check; on timeout the provider is not queried (fail closed). */
const BUDGET_TIMEOUT_MS = 2_000;
const REFRESH_MS = 60_000;

export class UsageLedger {
  private events: UsageEvent[] = [];
  private loaded?: Promise<void>;
  private loadedAt = 0;
  private writes: Promise<void> = Promise.resolve();
  /** Requests sent but not yet recorded, so concurrent callers can't overshoot a budget. */
  private pending = new Map<string, number>();

  /** `client` and `timeoutMs` are for tests: a stand-in for the service-role Supabase client and its budget-check timeout. */
  constructor(private opts: { dir?: string; serviceKey?: string; url?: string; client?: BudgetClient; timeoutMs?: number } = {}) {
    this.client = opts.client;
  }

  private get file() {
    return this.opts.dir ? path.join(this.opts.dir, "provider-usage.jsonl") : undefined;
  }

  private client?: BudgetClient;
  private warned = false;
  private db() {
    const { url, serviceKey } = this.opts;
    if (this.client) return this.client;
    if (url && serviceKey) this.client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    else if (process.env.NODE_ENV === "production" && !this.warned) {
      this.warned = true;
      // On serverless hosts the .data file is read-only or per instance, so budgets would reset on every cold start.
      console.warn("provider usage: SUPABASE_SERVICE_ROLE_KEY is not set; API budgets are only enforced per server instance");
    }
    return this.client;
  }

  /** Loads recent history once; with Supabase, refreshes so several server instances share counts. */
  load(): Promise<void> {
    const db = this.db();
    // With several instances these counts converge every REFRESH_MS. They feed the admin view; budgets use the DB counter (reserve).
    if (this.loaded && !(db && Date.now() - this.loadedAt > REFRESH_MS)) return this.loaded;
    this.loadedAt = Date.now();
    const since = new Date(Date.now() - RETAIN_DAYS * 86_400_000).toISOString();
    this.loaded = (async () => {
      const rows: UsageEvent[] = [];
      if (db) {
        // Budgets only need this UTC month. PostgREST caps each response (1,000 rows by default), so page through it.
        const now = new Date();
        const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
        const PAGE = 1000;
        for (let from = 0; from < 50 * PAGE; from += PAGE) {
          const { data, error } = await db.from(TABLE).select("at,provider,kind,outcome,deduped,url").gte("at", monthStart).order("at").range(from, from + PAGE - 1);
          if (error) throw new Error(`provider_usage read failed: ${error.message}`);
          rows.push(...((data ?? []) as UsageEvent[]));
          if (!data || data.length < PAGE) break;
        }
      } else if (this.file) {
        const text = await readFile(this.file, "utf8").catch((e: NodeJS.ErrnoException) => (e.code === "ENOENT" ? "" : Promise.reject(e)));
        for (const line of text.split("\n")) {
          try {
            const e = JSON.parse(line) as UsageEvent;
            if (typeof e.at === "string" && e.at >= since && typeof e.provider === "string") rows.push(e);
          } catch {
            // A torn final line after a crash is skipped, never fatal.
          }
        }
      }
      // Events recorded locally after the read started stay counted.
      const newest = rows.at(-1)?.at ?? "";
      this.events = [...rows, ...this.events.filter((e) => e.at > newest)];
    })();
    this.loaded.catch(() => (this.loaded = undefined));
    return this.loaded;
  }

  /** Throws if sending one more request would exceed today's or this month's budget. Reserves a slot otherwise. */
  async reserve(provider: string, now = new Date(), purpose: RequestPurpose = "discovery"): Promise<() => void> {
    const { daily, monthly } = budgetFor(provider);
    if (daily === undefined && monthly === undefined) return () => {};
    // The reserve never takes more than a quarter of a budget, so a small budget still leaves room to search.
    const held = (limit: number) => limit - effectiveLimit(provider, limit, purpose);
    const label = (limit: number) =>
      !held(limit) ? "" : purpose === "background" ? ` (background searches stop ${held(limit)} short so travellers keep the rest)` : ` (the last ${held(limit)} are kept for booking checks)`;
    const db = this.db();
    if (db) {
      // Shared state: one atomic, row-locked counter per provider per UTC day and month, so instances can't overshoot together.
      // The slot is spent once granted (errors count as spend, as in summary), so there is nothing to release.
      // Bounded: the request is aborted after the timeout, and the race guarantees the bound even if the abort is ignored.
      // Either way the result is an error, so the provider is not queried.
      const timeoutMs = this.opts.timeoutMs ?? BUDGET_TIMEOUT_MS;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const { data, error } = await Promise.race([
        db
          .rpc("provider_budget_reserve", {
            p_provider: provider,
            p_daily_limit: daily === undefined ? null : daily - held(daily),
            p_monthly_limit: monthly === undefined ? null : monthly - held(monthly),
          } as never)
          .abortSignal(AbortSignal.timeout(timeoutMs)),
        new Promise<{ data: null; error: { message: string } }>((resolve) => {
          timer = setTimeout(() => resolve({ data: null, error: { message: `timed out after ${timeoutMs} ms` } }), timeoutMs);
        }),
      ]).finally(() => clearTimeout(timer));
      const row = (Array.isArray(data) ? data[0] : data) as { allowed?: unknown; period?: unknown } | null;
      if (error || typeof row?.allowed !== "boolean") throw new Error(`provider budget check failed: ${error?.message ?? "unexpected response"}`);
      if (!row.allowed && row.period === "month" && monthly !== undefined) throw new BudgetError(`monthly budget of ${monthly} requests reached${label(monthly)}`);
      if (!row.allowed && daily !== undefined) throw new BudgetError(`daily budget of ${daily} requests reached${label(daily)}`);
      if (!row.allowed) throw new BudgetError("request budget reached");
      return () => {};
    }
    await this.load();
    const pending = this.pending.get(provider) ?? 0;
    const s = this.summary(now).find((x) => x.provider === provider);
    const over = (used: number, limit: number) => used + pending >= limit - held(limit);
    if (daily !== undefined && over(s?.today ?? 0, daily)) throw new BudgetError(`daily budget of ${daily} requests reached${label(daily)}`);
    if (monthly !== undefined && over(s?.month ?? 0, monthly)) throw new BudgetError(`monthly budget of ${monthly} requests reached${label(monthly)}`);
    this.pending.set(provider, pending + 1);
    let released = false;
    return () => {
      if (!released) this.pending.set(provider, (this.pending.get(provider) ?? 1) - 1);
      released = true;
    };
  }

  /**
   * Takes one slot of the engine's own budget for this provider (`bg_<provider>` counter in provider_budget). Needs the
   * shared Supabase counter: without it background requests are refused, never counted per instance. A slot is spent
   * once granted, even if the provider budget then refuses the request.
   */
  async reserveBackground(provider: string): Promise<void> {
    const { daily, monthly } = backgroundBudgetFor(provider);
    if (daily <= 0 || monthly <= 0) throw new BudgetError(`background budget for ${provider} is 0`);
    const db = this.db();
    if (!db) throw new BudgetError("background searches need the shared Supabase budget (SUPABASE_SERVICE_ROLE_KEY)");
    const timeoutMs = this.opts.timeoutMs ?? BUDGET_TIMEOUT_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const { data, error } = await Promise.race([
      db
        .rpc("provider_budget_reserve", { p_provider: backgroundKey(provider), p_daily_limit: daily, p_monthly_limit: monthly } as never)
        .abortSignal(AbortSignal.timeout(timeoutMs)),
      new Promise<{ data: null; error: { message: string } }>((resolve) => {
        timer = setTimeout(() => resolve({ data: null, error: { message: `timed out after ${timeoutMs} ms` } }), timeoutMs);
      }),
    ]).finally(() => clearTimeout(timer));
    const row = (Array.isArray(data) ? data[0] : data) as { allowed?: unknown; period?: unknown } | null;
    if (error || typeof row?.allowed !== "boolean") throw new Error(`background budget check failed: ${error?.message ?? "unexpected response"}`);
    if (!row.allowed) throw new BudgetError(`background ${row.period === "month" ? `monthly budget of ${monthly}` : `daily budget of ${daily}`} requests reached`);
  }

  record(e: UsageEvent): Promise<void> {
    this.events.push(e);
    const cutoff = new Date(Date.now() - RETAIN_DAYS * 86_400_000).toISOString();
    if (this.events.length > 5_000) this.events = this.events.filter((x) => x.at >= cutoff);
    const db = this.db();
    const file = this.file;
    // Writes are serialized so lines never interleave; a failed write is logged, never thrown into a search.
    this.writes = this.writes.then(async () => {
      try {
        if (db) {
          const { error } = await db.from(TABLE).insert(e as never); // untyped client: no generated DB types in this repo
          if (error) throw new Error(error.message);
        } else if (file) {
          await mkdir(path.dirname(file), { recursive: true });
          await appendFile(file, JSON.stringify(e) + "\n", "utf8");
        }
      } catch (err) {
        console.error("provider usage write failed", err);
      }
    });
    return this.writes;
  }

  /** Resolves once every queued write has finished. */
  flush(): Promise<void> {
    return this.writes;
  }

  recent(n = 20): UsageEvent[] {
    return this.events.slice(-n).reverse();
  }

  /** Per-provider counts for the UTC day and month containing `now`. */
  summary(now = new Date()) {
    const day = utcDay(now);
    const month = utcMonth(now);
    const by = new Map<string, { provider: string; today: number; month: number; deduped: number; blocked: number; errors: Record<string, number>; kinds: Record<string, number> }>();
    for (const e of this.events) {
      if (!e.at.startsWith(month)) continue;
      const s = by.get(e.provider) ?? { provider: e.provider, today: 0, month: 0, deduped: 0, blocked: 0, errors: {}, kinds: {} };
      by.set(e.provider, s);
      if (e.deduped) s.deduped++;
      else if (e.outcome === "budget") s.blocked++;
      if (!isSpend(e)) continue;
      s.month++;
      if (e.at.startsWith(day)) s.today++;
      s.kinds[e.kind] = (s.kinds[e.kind] ?? 0) + 1;
      if (e.outcome !== "ok") s.errors[e.outcome] = (s.errors[e.outcome] ?? 0) + 1;
    }
    return [...by.values()];
  }
}

export class BudgetError extends Error {}

const g = globalThis as unknown as { __fhUsage?: UsageLedger };

/** The process-wide ledger (shared across Next bundles via globalThis). */
export function usageLedger(): UsageLedger {
  if (!g.__fhUsage) {
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const dir = process.env.USAGE_DATA_DIR || (process.env.VITEST ? undefined : path.join(process.cwd(), ".data"));
    g.__fhUsage = serviceKey && supabaseUrl() ? new UsageLedger({ url: supabaseUrl(), serviceKey }) : new UsageLedger({ dir });
  }
  return g.__fhUsage;
}

/** Tests only: drop the process-wide ledger so the next call re-reads env. */
export function resetUsageLedger() {
  g.__fhUsage = undefined;
}
