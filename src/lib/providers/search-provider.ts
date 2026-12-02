import "server-only";
import type { Deal, SearchInput } from "@/lib/types";
import { ProviderError, type FlightProvider } from "./types";

const TTL_MS = 5 * 60_000;
const MAX_ENTRIES = 500;
const OPEN_MS = 2 * 60_000;
const FAILURES_TO_OPEN = 3;
export const PROVIDER_TIMEOUT_MS = 15_000;

interface Health {
  failures: number;
  retryAt: number;
  probing: boolean;
}
interface CachedSearch {
  expiresAt: number;
  value: Promise<Deal[]>;
}

// shortcut: cache and breaker health are local to a process; share them if deployed across multiple workers.
const cache = new Map<string, CachedSearch>();
const health = new Map<string, Health>();

export function providerHealth(id: string, now = Date.now()) {
  const state = health.get(id);
  return {
    state: state?.retryAt ? (state.retryAt > now ? "open" : "half-open") : "closed",
    consecutiveFailures: state?.failures ?? 0,
    retryAt: state?.retryAt || undefined,
  };
}

function withTimeout(provider: FlightProvider, input: SearchInput): Promise<Deal[]> {
  const signal = AbortSignal.timeout(provider.timeoutMs ?? PROVIDER_TIMEOUT_MS);
  return new Promise((resolve, reject) => {
    const onTimeout = () => reject(new ProviderError("timeout", `${provider.name} took too long to respond`));
    signal.addEventListener("abort", onTimeout, { once: true });
    Promise.resolve().then(() => provider.search(input, signal)).then(resolve, reject).finally(() => {
      signal.removeEventListener("abort", onTimeout);
    });
  });
}

export function searchProvider(provider: FlightProvider, input: SearchInput): Promise<Deal[]> {
  const sent = { ...input, maxPrice: undefined, compareMarket: undefined, region: undefined };
  const key = JSON.stringify([provider.id, provider.cacheScope?.(), sent], Object.keys(sent).sort());
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && now < hit.expiresAt) return hit.value;

  const state = health.get(provider.id) ?? { failures: 0, retryAt: 0, probing: false };
  health.set(provider.id, state);
  if (state.retryAt > now || state.probing)
    return Promise.reject(new ProviderError("circuit_open", `${provider.name} is temporarily paused after repeated errors`));
  const probe = state.retryAt > 0;
  state.probing = probe;

  for (const [k, v] of cache) if (v.expiresAt <= now) cache.delete(k);
  if (cache.size >= MAX_ENTRIES) {
    const oldestCompleted = [...cache].find(([, v]) => Number.isFinite(v.expiresAt));
    if (oldestCompleted) cache.delete(oldestCompleted[0]);
  }
  const entry: CachedSearch = {
    expiresAt: Infinity,
    value: withTimeout(provider, sent).then(deals => {
      if (probe || state.retryAt === 0) {
        state.failures = 0;
        state.retryAt = 0;
      }
      entry.expiresAt = Date.now() + TTL_MS;
      return deals;
    }, (error: unknown) => {
      cache.delete(key);
      const operational = !(error instanceof ProviderError) || ["unavailable", "timeout", "auth"].includes(error.kind);
      if ((probe || state.retryAt === 0) && operational) {
        state.failures++;
        if (probe || state.failures >= FAILURES_TO_OPEN) state.retryAt = Date.now() + OPEN_MS;
      }
      throw error;
    }).finally(() => {
      if (probe) state.probing = false;
    }),
  };
  cache.set(key, entry);
  return entry.value;
}
