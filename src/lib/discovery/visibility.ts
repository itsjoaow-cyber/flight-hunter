/** Most discovery deals any reader gets at once. */
export const DISCOVERY_LIST_LIMIT = 50;

/**
 * Cached-only cards stay hidden until the owner confirms the Travelpayouts terms (docs/discovery-engine.md, Q1).
 * Only the exact value "1" turns them on.
 */
export function publishCachedAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.DISCOVERY_PUBLISH_CACHED?.trim() === "1";
}
