import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const DEMO_COOKIE = "fh_demo";

// Without APP_SECRET a random per-process secret is used: demo sessions and unsaved result tokens reset on restart.
const g = globalThis as unknown as { __fhSecret?: string };
function secret(): string {
  return process.env.APP_SECRET || (g.__fhSecret ??= randomBytes(32).toString("hex"));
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
