import type { DiscoveryConfig } from "./config";
import type { Candidate, DealUpsert, HistorySnapshot, Snapshot, VerifyOutcome } from "./model";
import { planRequests } from "./plan";
import { buildDealRow } from "./publish";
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
  /** first_seen_at of existing deals by scope_key. */
  firstSeen(keys: string[]): Promise<Map<string, Date>>;
  upsertDeals(rows: DealUpsert[]): Promise<void>;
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
function errorKind(e: unknown): "budget" | "auth" | "other" {
  const kind = (e as { kind?: unknown } | null)?.kind;
  if (kind === "rate_limited") return "budget";
  if (kind === "auth") return "auth";
  return "other";
}

/**
 * One discovery run: expire → generate (cached) → score → verify (live, capped) → publish → prune.
 * Stops a step at the first budget refusal or rejected credential and reports why; never retries inside a run.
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
  const candidates = scoreCandidates(snapshots, history, { cfg, runId, now, truncated }).slice(0, MAX_DEALS_PER_RUN);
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
      const kind = errorKind(e);
      outcomes.set(c, { kind: "unverified" });
      if (kind === "budget") {
        summary.reason ??= "budget_verify";
        stopped = true;
        continue;
      }
      summary.serpRequests++;
      summary.failures++;
      if (kind === "auth") {
        summary.reason ??= "provider_auth";
        stopped = true;
      }
    }
  }

  // Publish.
  if (candidates.length) {
    const seen = await deps.firstSeen(candidates.map((c) => c.dealKey));
    const rows = candidates.map((c) => buildDealRow(c, outcomes.get(c)!, { now, firstSeenAt: seen.get(c.dealKey), runId, allowCached: ctx.allowCached }));
    await deps.upsertDeals(rows);
    summary.published = rows.filter((r) => r.published).length;
  }

  await deps.pruneSnapshots(new Date(now.getTime() - SNAPSHOT_RETENTION_DAYS * DAY));
  if (summary.reason || summary.failures) summary.status = "partial";
  return summary;
}
