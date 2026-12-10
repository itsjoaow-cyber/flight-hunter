import { createHash, timingSafeEqual } from "node:crypto";

/** Shorter tokens are treated as unset: the detailed health view is then disabled entirely. */
export const MIN_HEALTH_TOKEN_LENGTH = 32;

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

/**
 * True only for `Authorization: Bearer <HEALTH_TOKEN>` with a usable HEALTH_TOKEN (32+ characters).
 * Both sides are hashed to equal-length SHA-256 digests and compared with timingSafeEqual, so neither the token's
 * content nor its length leaks through response timing.
 */
export function detailAuthorized(authorization: string | null | undefined, env: Record<string, string | undefined>): boolean {
  const expected = env.HEALTH_TOKEN;
  if (!expected || expected.length < MIN_HEALTH_TOKEN_LENGTH) return false;
  const m = /^Bearer[ ]+(\S+)[ ]*$/i.exec(authorization ?? "");
  if (!m) return false;
  return timingSafeEqual(digest(m[1]), digest(expected));
}
