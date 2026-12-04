import { secretProblem } from "@/lib/auth/sign";

export type CheckLevel = "ok" | "warn" | "fail";
export interface HealthCheck {
  name: "app_secret" | "site_url" | "auth" | "shared_budget" | "providers";
  level: CheckLevel;
  detail: string;
}
export interface Health {
  status: "ok" | "degraded" | "unavailable";
  checks: HealthCheck[];
}

type Env = Record<string, string | undefined>;

/**
 * Readiness of this server's configuration, for host health checks and automated rollback.
 * Pure: reads only the given env and provider flags, makes no network, database or provider call.
 * Details are fixed strings: never echo a value, token, URL or hostname from the environment.
 * A failed check means the instance cannot serve correctly (503); a warning means it serves in a reduced mode.
 */
export function readiness(env: Env, configuredProviders: number): Health {
  const prod = env.NODE_ENV === "production";
  const supabase = Boolean(env.NEXT_PUBLIC_SUPABASE_URL && (env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
  const demo = !supabase && (!prod || env.ALLOW_DEMO_AUTH === "1");
  const checks: HealthCheck[] = [];

  checks.push(secretProblem(env, demo) ? { name: "app_secret", level: "fail", detail: "APP_SECRET is missing or too short" } : { name: "app_secret", level: "ok", detail: "signing secret usable" });

  const site = env.NEXT_PUBLIC_SITE_URL ?? "";
  if (!prod || !supabase) checks.push({ name: "site_url", level: "ok", detail: "not required in this mode" });
  else if (!site) checks.push({ name: "site_url", level: "fail", detail: "NEXT_PUBLIC_SITE_URL is required to send sign-in links" });
  else if (!site.startsWith("https://")) checks.push({ name: "site_url", level: "warn", detail: "NEXT_PUBLIC_SITE_URL is not https" });
  else checks.push({ name: "site_url", level: "ok", detail: "configured" });

  if (supabase) checks.push({ name: "auth", level: "ok", detail: "supabase" });
  else if (demo) checks.push({ name: "auth", level: prod ? "warn" : "ok", detail: "demo personas" });
  else checks.push({ name: "auth", level: "warn", detail: "sign-in unavailable" });

  // Mirrors usageLedger(): without the service-role key, provider budgets are per instance and reset on restart.
  const shared = Boolean(env.SUPABASE_SERVICE_ROLE_KEY && env.NEXT_PUBLIC_SUPABASE_URL);
  checks.push(shared ? { name: "shared_budget", level: "ok", detail: "shared across instances" } : { name: "shared_budget", level: prod ? "warn" : "ok", detail: "per instance only" });

  checks.push(configuredProviders > 0 ? { name: "providers", level: "ok", detail: `${configuredProviders} configured` } : { name: "providers", level: prod ? "warn" : "ok", detail: "none configured; sample data only" });

  const status = checks.some((c) => c.level === "fail") ? "unavailable" : checks.some((c) => c.level === "warn") ? "degraded" : "ok";
  return { status, checks };
}
