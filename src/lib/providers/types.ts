import { createHash } from "node:crypto";
import type { Deal, SearchInput } from "@/lib/types";
import { BudgetError, isCredentialParam, redactForLog, redactPath, stripCredentials, usageLedger, type RequestPurpose } from "@/lib/usage/ledger";

export type ProviderErrorKind = "timeout" | "rate_limited" | "auth" | "unavailable" | "bad_request";

export class ProviderError extends Error {
  constructor(
    public kind: ProviderErrorKind,
    message: string,
    /** HTTP status when the error came from a provider response. */
    public status?: number,
  ) {
    super(message);
  }
}

export interface FlightProvider {
  id: string;
  name: string;
  /** "live" = bookable supplier offers, "cached" = previously observed prices, "demo" = sample data. */
  kind: "live" | "cached" | "demo";
  supportsAnywhere: boolean;
  economyOnly: boolean;
  configured(): boolean;
  search(input: SearchInput, signal: AbortSignal): Promise<Deal[]>;
}

export function googleFlightsUrl(origin: string, destination: string, depart: string, ret?: string): string {
  const q = `Flights from ${origin} to ${destination} on ${depart}${ret ? ` returning ${ret}` : " one way"}`;
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}`;
}

const inflight = new Map<string, Promise<Response>>();

/** One line for the startup log: which providers are live and which are not configured (names only, never values). */
export function describeProviderMode(status: { id: string; configured: boolean }[]): string {
  const live = status.filter((p) => p.configured).map((p) => p.id);
  const off = status.filter((p) => !p.configured).map((p) => p.id);
  if (!live.length) return "flight providers: no flight provider is configured; searches use demo sample fares";
  return `flight providers: live: ${live.join(", ")}${off.length ? `; not configured: ${off.join(", ")}` : ""}`;
}

/**
 * Auth-failure pause: after a provider rejects a credential (HTTP 401), requests with that same credential fail at once
 * for PROVIDER_AUTH_PAUSE_MINUTES (default 15; 0 = off), with no network call and no budget reserved. Keyed by provider
 * plus a hash of the credential, so rotating the key lifts the pause and a request carrying no credential is never paused.
 * A 403 is logged but never pauses: it can mean a missing permission or a forbidden resource, not a bad credential.
 */
const pauses = ((globalThis as unknown as { __fhAuthPause?: Map<string, number> }).__fhAuthPause ??= new Map());

function authPauseMs(): number {
  const v = process.env.PROVIDER_AUTH_PAUSE_MINUTES?.trim();
  const n = v ? Number(v) : 15;
  return Number.isFinite(n) && n >= 0 ? n * 60_000 : 15 * 60_000;
}

function pauseKey(provider: string, url: URL, init: RequestInit): string | undefined {
  let credential: string | null = null;
  for (const [k, v] of url.searchParams) if (isCredentialParam(k)) credential = v;
  if (!credential) {
    const h = new Headers(init.headers);
    credential = h.get("authorization") ?? h.get("x-access-token") ?? h.get("x-api-key");
  }
  return credential ? `${provider}:${createHash("sha256").update(credential).digest("hex").slice(0, 16)}` : undefined;
}

/** Tests only: clear every auth pause. */
export function resetProviderPauses() {
  pauses.clear();
}

/** Every provider failure is logged with the provider's id; messages are our own and never contain URLs or keys. */
function logProviderError(provider: string, kind: string, e: ProviderError) {
  console.warn(`[provider:${provider}] ${e.kind} on ${kind}: ${e.message}`);
}

/** Booking checks re-price one chosen trip (SerpApi departure/booking tokens, a Duffel offer refresh) and may use the checkout reserve. */
export function purposeOf(u: URL): RequestPurpose {
  if (u.searchParams.has("booking_token") || u.searchParams.has("departure_token")) return "checkout";
  if (/^\/air\/offers\/off_/.test(u.pathname)) return "checkout";
  return "discovery";
}

/** A programming error: a background (discovery engine) request must never be a booking check. */
export class BackgroundPurposeError extends Error {}

export interface ProviderFetchOptions {
  /** Only "background" may be set by a caller; booking checks are recognized from the URL, never declared. */
  purpose?: "background";
}

/**
 * The only way providers call out. Enforces the provider's usage budget, records every request in
 * the usage ledger, and shares one fetch between identical concurrent bodiless GETs (each caller
 * gets its own clone of the response).
 */
export function providerFetch(url: string, init: RequestInit, providerName: string, opts: ProviderFetchOptions = {}): Promise<Response> {
  const provider = providerName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const clean = stripCredentials(url);
  const parsed = new URL(url);
  const background = opts.purpose === "background";
  // Never re-purpose: a background call carrying a booking reference (departure_token, booking_token, a Duffel offer
  // refresh) would spend the checkout reserve. Refused before any budget, pause or network step.
  if (background && purposeOf(parsed) === "checkout")
    return Promise.reject(new BackgroundPurposeError("background requests must not carry booking references"));
  const purpose: RequestPurpose = background ? "background" : purposeOf(parsed);
  const kind = `${provider}:${parsed.searchParams.get("engine") ?? redactPath(parsed.pathname)}`;
  const pause = pauseKey(provider, parsed, init);
  const pausedUntil = pause ? pauses.get(pause) : undefined;
  if (pause && pausedUntil !== undefined && pausedUntil <= Date.now()) pauses.delete(pause); // expired: drop it
  if (pausedUntil !== undefined && pausedUntil > Date.now())
    return Promise.reject(new ProviderError("auth", `${providerName} rejected the configured credentials, so it is paused for a few minutes`));
  const ledger = usageLedger();
  const log = (outcome: string, deduped: boolean) =>
    void ledger.record({ at: new Date().toISOString(), provider, kind, outcome, deduped, url: redactForLog(url) });

  // A body or a method other than GET could mean a different answer, so only plain GETs are shared.
  // Background requests are never shared, so each one is counted against both budgets.
  const key = !background && !init.body && (init.method ?? "GET").toUpperCase() === "GET" ? `${provider} ${clean}` : undefined;
  const shared = key ? inflight.get(key) : undefined;
  if (shared)
    return shared.then(
      (res) => {
        log("ok", true);
        return res.clone();
      },
      (e) => {
        log(e instanceof ProviderError ? e.kind : "unavailable", true);
        throw e;
      },
    );

  const sent = (async () => {
    let release: () => void;
    try {
      // Background: the engine's own budget first (spent even if the provider budget then refuses), then the provider's.
      if (background) await ledger.reserveBackground(provider);
      release = await ledger.reserve(provider, new Date(), purpose);
    } catch (e) {
      if (!(e instanceof BudgetError)) {
        console.error("provider usage ledger unavailable", e);
        throw new ProviderError("unavailable", `${providerName} usage could not be checked, so it was not queried`);
      }
      log("budget", false);
      const refused = new ProviderError("rate_limited", `${providerName} ${e.message}, so it was not queried. Try again later.`);
      logProviderError(provider, kind, refused);
      throw refused;
    }
    try {
      const res = await mappedFetch(url, init, providerName);
      log("ok", false);
      return res;
    } catch (e) {
      log(e instanceof ProviderError ? e.kind : "unavailable", false);
      if (e instanceof ProviderError) {
        logProviderError(provider, kind, e);
        const ms = authPauseMs();
        if (e.kind === "auth" && e.status === 401 && pause && ms > 0 && !((pauses.get(pause) ?? 0) > Date.now())) {
          pauses.set(pause, Date.now() + ms);
          console.warn(`[provider:${provider}] credentials rejected; pausing this provider for ${ms / 60_000} minutes (PROVIDER_AUTH_PAUSE_MINUTES)`);
        }
      }
      throw e;
    } finally {
      release();
    }
  })();
  if (!key) return sent;
  // shortcut: joiners share the first caller's abort signal; fine while identical requests come from identical searches.
  inflight.set(key, sent);
  const done = () => void inflight.delete(key);
  sent.then(done, done);
  return sent.then((res) => res.clone());
}

/** Maps fetch failures/HTTP statuses to user-meaningful provider errors. */
async function mappedFetch(url: string, init: RequestInit, providerName: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store" });
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError"))
      throw new ProviderError("timeout", `${providerName} took too long to respond`);
    throw new ProviderError("unavailable", `${providerName} could not be reached`);
  }
  if (res.ok) return res;
  if (res.status === 429) throw new ProviderError("rate_limited", `${providerName} rate limit reached, try again shortly`);
  if (res.status === 401 || res.status === 403) throw new ProviderError("auth", `${providerName} rejected the configured credentials`, res.status);
  if (res.status === 400 || res.status === 422) throw new ProviderError("bad_request", `${providerName} could not run this search`);
  throw new ProviderError("unavailable", `${providerName} is temporarily unavailable (HTTP ${res.status})`);
}
