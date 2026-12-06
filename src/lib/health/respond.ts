import { configChecks, httpStatus, overall, type HealthCheck, type HealthStatus } from "./readiness";
import { detailAuthorized } from "./token";

type Env = Record<string, string | undefined>;

/** A budget figure: whole percent used, "unlimited" when no budget is set, "unavailable" when the ledger could not be read. */
export type BudgetUse = number | "unlimited" | "unavailable";
export interface ProviderBudget {
  provider: string;
  daily: BudgetUse;
  monthly: BudgetUse;
}
export interface PublicHealth {
  status: HealthStatus;
}
export interface DetailedHealth extends PublicHealth {
  checks: HealthCheck[];
  budgets: ProviderBudget[];
}

export interface HealthDeps {
  env: Env;
  configuredProviders: () => number;
  /** Provider ids whose budgets are reported (the real providers, configured or not). */
  providerIds: readonly string[];
  /** Read-only use of the usage ledger: load() then summary(). Only called for an authorized detailed request. */
  ledger: () => { load(): Promise<void>; summary(now?: Date): { provider: string; today: number; month: number }[] };
  budgetFor: (provider: string) => { daily?: number; monthly?: number };
  now?: () => number;
  ledgerTimeoutMs?: number;
}

const LEDGER_TIMEOUT_MS = 2_000;
/** Detailed results are reused this long, so a token holder polling hard cannot turn the probe into database load. */
export const DETAIL_CACHE_MS = 30_000;
const HEADERS = { "Cache-Control": "no-store" };

const pct = (used: number, limit: number | undefined): BudgetUse =>
  limit === undefined ? "unlimited" : limit <= 0 ? 100 : Math.round((used / limit) * 100);

async function readLedger(deps: HealthDeps, now: Date): Promise<Map<string, { today: number; month: number }> | null> {
  const timeoutMs = deps.ledgerTimeoutMs ?? LEDGER_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const ledger = deps.ledger();
    const timedOut = new Promise<"timeout">((resolve) => (timer = setTimeout(() => resolve("timeout"), timeoutMs)));
    if ((await Promise.race([ledger.load().then(() => "ok" as const), timedOut])) === "timeout") return null;
    return new Map(ledger.summary(now).map((s) => [s.provider, { today: s.today, month: s.month }]));
  } catch {
    // Never surface the error text: it can name hosts, tables or projects. The fixed string is "unavailable".
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function detailed(deps: HealthDeps, config: HealthCheck[]): Promise<DetailedHealth> {
  const now = new Date(deps.now?.() ?? Date.now());
  const usage = await readLedger(deps, now);
  const ledgerCheck: HealthCheck = usage ? { name: "usage_ledger", level: "ok", detail: "readable" } : { name: "usage_ledger", level: "warn", detail: "unavailable" };
  const budgets = deps.providerIds.map((provider): ProviderBudget => {
    const b = deps.budgetFor(provider);
    const u = usage?.get(provider) ?? { today: 0, month: 0 };
    return {
      provider,
      daily: !usage && b.daily !== undefined ? "unavailable" : pct(u.today, b.daily),
      monthly: !usage && b.monthly !== undefined ? "unavailable" : pct(u.month, b.monthly),
    };
  });
  const checks = [...config, ledgerCheck];
  return { status: overall(checks), checks, budgets };
}

/**
 * GET /api/health. Public callers (no or wrong token, or detail disabled because HEALTH_TOKEN is unset or short) get only
 * `{ status }`, computed from configuration alone: no ledger, database or provider work. `Authorization: Bearer <HEALTH_TOKEN>`
 * adds fixed-string checks and budget percentages, cached for DETAIL_CACHE_MS. Never calls flight providers or SerpApi.
 */
export function createHealthHandler(deps: HealthDeps) {
  let cache: { at: number; value: Promise<DetailedHealth> } | undefined;
  const clock = () => deps.now?.() ?? Date.now();

  return async function handle(request: Request): Promise<Response> {
    const config = configChecks(deps.env, deps.configuredProviders());
    if (!detailAuthorized(request.headers.get("authorization"), deps.env)) {
      const status = overall(config);
      const body: PublicHealth = { status };
      return Response.json(body, { status: httpStatus(status), headers: HEADERS });
    }
    if (!cache || clock() - cache.at >= DETAIL_CACHE_MS) {
      const entry = { at: clock(), value: detailed(deps, config) };
      // A rejected computation is never reused: the next authorized request recomputes instead of failing for 30 s.
      entry.value.catch(() => {
        if (cache === entry) cache = undefined;
      });
      cache = entry;
    }
    const body = await cache.value;
    return Response.json(body, { status: httpStatus(body.status), headers: HEADERS });
  };
}

/** HEAD /api/health for uptime monitors: the public status code, no body, no ledger work. */
export function headStatus(deps: Pick<HealthDeps, "env" | "configuredProviders">): Response {
  return new Response(null, { status: httpStatus(overall(configChecks(deps.env, deps.configuredProviders()))), headers: HEADERS });
}
