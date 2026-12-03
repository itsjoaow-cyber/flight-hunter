import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isDemoAuth } from "@/lib/env";

export const DEMO_COOKIE = "fh_demo";

// Development (and an opted-in private demo server) may use a random per-process secret: tokens reset on restart.
// A real production deploy must set a stable APP_SECRET, or tokens break across restarts and instances.
const g = globalThis as unknown as { __fhSecret?: string };
/** Why this environment's secret is unusable, or null when fine. Checked at startup (instrumentation.ts) and on use. */
export function secretProblem(env: Record<string, string | undefined> = process.env, demo = isDemoAuth()): string | null {
  if (env.NODE_ENV !== "production") return null;
  const s = env.APP_SECRET;
  if (s) return s.length >= 32 ? null : "APP_SECRET must be at least 32 characters";
  // Only an active private demo server (no Supabase, ALLOW_DEMO_AUTH=1) may run with a per-process secret.
  return demo ? null : "APP_SECRET must be set in production (32+ random characters)";
}

export function secret(env: Record<string, string | undefined> = process.env, demo = isDemoAuth()): string {
  const problem = secretProblem(env, demo);
  if (problem) throw new Error(problem);
  return env.APP_SECRET || (g.__fhSecret ??= randomBytes(32).toString("hex"));
}

const mac = (purpose: string, payload: string) => createHmac("sha256", secret()).update(`${purpose}:${payload}`).digest("base64url");

/** `payload.signature` where payload is base64url, bound to a purpose so tokens can't be swapped between uses. */
export function signToken(purpose: string, payload: string): string {
  const p = Buffer.from(payload).toString("base64url");
  return `${p}.${mac(purpose, p)}`;
}

export function verifyToken(purpose: string, token: string | undefined | null): string | null {
  if (!token) return null;
  const i = token.lastIndexOf(".");
  if (i <= 0) return null;
  const p = token.slice(0, i);
  const given = Buffer.from(token.slice(i + 1));
  const expected = Buffer.from(mac(purpose, p));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return Buffer.from(p, "base64url").toString();
}
