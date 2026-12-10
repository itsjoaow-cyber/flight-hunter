import type { DiscoveryConfig } from "./config";
import type { CachedRefresh, Candidate, DealUpsert, ExistingDeal, HistorySnapshot, Snapshot, VerifyOutcome } from "./model";
import { planRequests } from "./plan";
import { DEAL_MAX_AGE_MS, planDealWrite } from "./publish";
import { scoreCandidates } from "./score";
import { parseTpResponse, tpUrl } from "./snapshots";
import { matchLive, serpParams, verifyOutcome } from "./verify";

/** Most deal rows one run writes; verification is capped separately by `candidatesPerRun`. */
export const MAX_DEALS_PER_RUN = 20;
export const SNAPSHOT_RETENTION_DAYS = 90;
const DAY = 86_400_000;

/**
 * Everything the run touches outside this module, injected so the core is testable with no network or database.
 * B5 wires these to providerFetch (purpose "background") and the service-role Supabase client.
 */
export interface DiscoveryDeps {
  /** One Travelpayouts request; resolves to the parsed JSON body. Throws a ProviderError-like `{ kind }` on failure. */
  fetchTp(url: string): Promise<unknown>;
  /** One SerpApi Google Flights request with these parameters; resolves to the parsed JSON body. */
  serpSearch(params: Record<string, string>): Promise<unknown>;
  /** Stored snapshots for these routes fetched at or after `since`. */
  loadHistory(routes: { origin: string; destination: string }[], since: Date): Promise<HistorySnapshot[]>;
  saveSnapshots(rows: Snapshot[]): Promise<void>;
  /** Stored deals by scope_key (first seen time and status). */
  existingDeals(keys: string[]): Promise<Map<string, ExistingDeal>>;
  upsertDeals(rows: DealUpsert[]): Promise<void>;
  /** Updates only the given cached-side columns of existing deals (matched by scope_key). */
  refreshCached(rows: CachedRefresh[]): Promise<void>;
  /** Marks deals whose expires_at has passed as expired and unpublished. */
  expireDeals(now: Date): Promise<void>;
  pruneSnapshots(before: Date): Promise<void>;
  countryOf(code: string): string | undefined;
}

export interface RunSummary {
  status: "ok" | "partial" | "skipped";
  reason: string | null;
  tpRequests: number;
  serpRequests: number;
  candidates: number;
  verified: number;
  published: number;
  failures: number;
}

/** Budget refusals come back as rate_limited, a rejected credential as auth (see providerFetch). */
function errorKind(e: unknown): "budget" | "auth" | "unavailable" | "other" {
  const kind = (e as { kind?: unknown } | null)?.kind;
  if (kind === "rate_limited") return "budget";
  if (kind === "auth") return "auth";
  if (kind === "timeout" || kind === "unavailable") return "unavailable";
  return "other";
}

/**
 * One discovery run: expire → generate (cached) → score → verify (live, capped) → publish → prune.
 * Generation stops at the first budget refusal or rejected credential; verification stops at any failure (budget,
 * credential, timeout, unavailable, anything else). The reason is reported; nothing is retried inside a run.
 */
export async function runDiscovery(deps: DiscoveryDeps, ctx: { cfg: DiscoveryConfig; now: Date; runId: string; allowCached: boolean; marker?: string; clock?: () => Date }): Promise<RunSummary> {
  const { cfg, now, runId } = ctx;
  const summary: RunSummary = { status: "ok", reason: null, tpRequests: 0, serpRequests: 0, candidates: 0, verified: 0, published: 0, failures: 0 };
  if (!cfg.origins.length || !cfg.destinations.length) return { ...summary, status: "skipped", reason: "no_routes" };

  await deps.expireDeals(now);

  // Generate: cached prices, one request at a time so a budget refusal stops the step.
  const snapshots: Snapshot[] = [];
  const truncated = new Set<number>();
  const plan = planRequests(cfg, now);
  for (const [responseId, req] of plan.entries()) {
    try {
      const body = await deps.fetchTp(tpUrl(req, cfg));
      summary.tpRequests++;
      const parsed = parseTpResponse(body, { req, cfg, now, runId, responseId, countryOf: deps.countryOf, marker: ctx.marker });
      if (parsed.truncated) truncated.add(responseId);
      snapshots.push(...parsed.snapshots);
    } catch (e) {
      const kind = errorKind(e);
      if (kind === "budget") {
        summary.reason = "budget_tp";
        break;
      }
      summary.tpRequests++;
      summary.failures++;
      if (kind === "auth") {
        summary.reason = "provider_auth";
        break;
      }
    }
  }
  if (snapshots.length) await deps.saveSnapshots(snapshots);

  // Score against stored history (the current run is excluded inside scoreCandidates).
  const routes = [...new Map(snapshots.map((s) => [`${s.origin}-${s.destination}`, { origin: s.origin, destination: s.destination }])).values()];
  const history = routes.length ? await deps.loadHistory(routes, new Date(now.getTime() - 60 * DAY)) : [];
  const scored = scoreCandidates(snapshots, history, { cfg, runId, now, truncated }).slice(0, MAX_DEALS_PER_RUN);
  // Look up stored deals before verifying: a deal past first seen + 72 h can never show again, so it gets no recheck
  // (no SerpApi request is spent on it) and no write.
  const existing = scored.length ? await deps.existingDeals(scored.map((c) => c.dealKey)) : new Map<string, ExistingDeal>();
  const candidates = scored.filter((c) => {
    const seen = existing.get(c.dealKey)?.firstSeenAt;
    return !seen || seen.getTime() + DEAL_MAX_AGE_MS > now.getTime();
  });
  summary.candidates = candidates.length;

  // Verify the best few live; the rest stay unverified.
  const outcomes = new Map<Candidate, VerifyOutcome>();
  let stopped = summary.reason === "provider_auth";
  for (const [i, c] of candidates.entries()) {
    if (stopped || i >= cfg.candidatesPerRun) {
      outcomes.set(c, { kind: "unverified" });
      continue;
    }
    try {
      const body = await deps.serpSearch(serpParams(c));
      summary.serpRequests++;
      const outcome = verifyOutcome(c, matchLive(body, c, (ctx.clock ?? (() => new Date()))().toISOString()));
      outcomes.set(c, outcome);
      if (outcome.kind === "verified") summary.verified++;
    } catch (e) {
      // Any failure stops verification for the rest of the run (design §3.4); candidates left stay unverified.
      const kind = errorKind(e);
      outcomes.set(c, { kind: "unverified" });
      stopped = true;
      if (kind === "budget") {
        summary.reason ??= "budget_verify";
        continue;
      }
      summary.serpRequests++;
      summary.failures++;
      summary.reason ??= kind === "auth" ? "provider_auth" : "verify_unavailable";
    }
  }

  // Publish.
  if (candidates.length) {
    const writes = candidates.map((c) => planDealWrite(c, outcomes.get(c)!, { now, existing: existing.get(c.dealKey), runId, allowCached: ctx.allowCached }));
    const upserts = writes.flatMap((w) => (w.kind === "upsert" ? [w.row] : []));
    const refreshes = writes.flatMap((w) => (w.kind === "refresh" ? [w.row] : []));
    if (upserts.length) await deps.upsertDeals(upserts);
    if (refreshes.length) await deps.refreshCached(refreshes);
    // A refreshed verified deal stays published (verified rows are always published).
    summary.published = upserts.filter((r) => r.published).length + refreshes.length;
  }

  await deps.pruneSnapshots(new Date(now.getTime() - SNAPSHOT_RETENTION_DAYS * DAY));
  if (summary.reason || summary.failures) summary.status = "partial";
  return summary;
}
