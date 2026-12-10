import { CURRENCIES, MARKET_CODES } from "@/lib/types";

/**
 * Discovery engine settings (docs/discovery-engine.md §5). Every value is read from the server environment; with
 * nothing set the engine is off and has nothing to do. Bad values fall back to the safe default, never to "more".
 */
export interface DiscoveryConfig {
  enabled: boolean;
  origins: string[];
  destinations: string[];
  monthsAhead: number;
  tpRequestsPerRun: number;
  candidatesPerRun: number;
  verifiedTtlMinutes: number;
  minHistory: number;
  dropPct: number;
  currency: string;
  market: string;
}

export const MAX_ORIGINS = 2;
export const MAX_DESTINATIONS = 20;

type Env = Record<string, string | undefined>;

function int(env: Env, name: string, fallback: number, min: number, max: number): number {
  const v = env[name]?.trim();
  if (!v) return fallback;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

function airportsList(v: string | undefined, max: number): string[] {
  const codes = (v ?? "").split(",").map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z]{3}$/.test(c));
  return [...new Set(codes)].slice(0, max);
}

export function discoveryConfig(env: Env = process.env): DiscoveryConfig {
  const currency = env.DISCOVERY_CURRENCY?.trim().toUpperCase() ?? "";
  const market = env.DISCOVERY_MARKET?.trim().toLowerCase() ?? "";
  const origins = airportsList(env.DISCOVERY_ORIGINS, MAX_ORIGINS);
  return {
    // Only the exact value "1" turns the engine on.
    enabled: env.DISCOVERY_ENABLED?.trim() === "1",
    origins,
    destinations: airportsList(env.DISCOVERY_DESTINATIONS, MAX_DESTINATIONS).filter((d) => !origins.includes(d)),
    monthsAhead: int(env, "DISCOVERY_MONTHS_AHEAD", 2, 1, 6),
    tpRequestsPerRun: int(env, "DISCOVERY_TP_REQUESTS_PER_RUN", 12, 0, 50),
    candidatesPerRun: int(env, "DISCOVERY_CANDIDATES_PER_RUN", 3, 0, 10),
    verifiedTtlMinutes: int(env, "DISCOVERY_VERIFIED_TTL_MINUTES", 180, 5, 1440),
    minHistory: int(env, "DISCOVERY_MIN_HISTORY", 8, 5, 100),
    dropPct: int(env, "DISCOVERY_DROP_PCT", 20, 5, 90),
    currency: (CURRENCIES as readonly string[]).includes(currency) ? currency : "USD",
    market: (MARKET_CODES as readonly string[]).includes(market) ? market : "us",
  };
}
