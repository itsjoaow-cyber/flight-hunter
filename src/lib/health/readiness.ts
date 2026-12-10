import { secretProblem } from "@/lib/auth/sign";

/*
 * Configuration readiness for GET /api/health. Adapted with credit from draft PR #91 (issue #90, Team B), which
 * first wrote these checks; this version is split so the public response can stay minimal (see ./respond.ts).
 */

export type CheckLevel = "ok" | "warn" | "fail";
export type HealthStatus = "ok" | "degraded" | "unavailable";
export interface HealthCheck {
  name: "app_secret" | "site_url" | "auth" | "shared_store" | "providers" | "usage_ledger";
  level: CheckLevel;
  /** A fixed string. Never an environment value, key, URL, hostname or email. */
  detail: string;
}

type Env = Record<string, string | undefined>;

/**
 * Pure: reads only the given env and the configured-provider count; no network, database or provider call, so it is
 * cheap enough for every public probe. A failed check means the instance cannot serve correctly (503); a warning means
 * it serves in a reduced mode (200, "degraded").
 */
export function configChecks(env: Env, configuredProviders: number): HealthCheck[] {
  const prod = env.NODE_ENV === "production";
  // Same rules as src/lib/env.ts, evaluated over the given env so tests never depend on process.env.
  const supabase = Boolean(env.NEXT_PUBLIC_SUPABASE_URL && (env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
  const demo = !supabase && (!prod || env.ALLOW_DEMO_AUTH === "1");
  const checks: HealthCheck[] = [];

  checks.push(
    secretProblem(env, demo)
      ? { name: "app_secret", level: "fail", detail: "APP_SECRET is missing or too short" }
      : { name: "app_secret", level: "ok", detail: "signing secret usable" },
  );

  const site = env.NEXT_PUBLIC_SITE_URL ?? "";
  if (!prod || !supabase) checks.push({ name: "site_url", level: "ok", detail: "not required in this mode" });
  else if (!site) checks.push({ name: "site_url", level: "fail", detail: "NEXT_PUBLIC_SITE_URL is required to send sign-in links" });
  else if (!site.startsWith("https://")) checks.push({ name: "site_url", level: "warn", detail: "NEXT_PUBLIC_SITE_URL is not https" });
  else checks.push({ name: "site_url", level: "ok", detail: "configured" });

  if (supabase) checks.push({ name: "auth", level: "ok", detail: "supabase" });
  else if (demo) checks.push({ name: "auth", level: prod ? "warn" : "ok", detail: "demo personas" });
  else checks.push({ name: "auth", level: "warn", detail: "sign-in unavailable" });

  // Mirrors usageLedger() and rate-limit sharedClient(): without the service-role key, budgets and rate limits are per instance.
  const shared = Boolean(env.SUPABASE_SERVICE_ROLE_KEY && env.NEXT_PUBLIC_SUPABASE_URL);
  checks.push(
    shared
      ? { name: "shared_store", level: "ok", detail: "budgets and rate limits shared across instances" }
      : { name: "shared_store", level: prod ? "warn" : "ok", detail: "per instance only" },
  );

  checks.push(
    configuredProviders > 0
      ? { name: "providers", level: "ok", detail: `${Math.floor(configuredProviders)} configured` }
      : { name: "providers", level: prod ? "warn" : "ok", detail: "none configured; sample data only" },
  );
  return checks;
}

export function overall(checks: HealthCheck[]): HealthStatus {
  if (checks.some((c) => c.level === "fail")) return "unavailable";
  return checks.some((c) => c.level === "warn") ? "degraded" : "ok";
}

export const httpStatus = (s: HealthStatus) => (s === "unavailable" ? 503 : 200);
