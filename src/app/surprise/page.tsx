import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { CopyLinkButton } from "@/components/copy-button";
import { SurpriseForm, SurpriseResults } from "@/components/surprise";
import { Notice } from "@/components/ui";
import { airports } from "@/lib/airports/server";
import { getSession } from "@/lib/auth/session";
import { formatDate, formatMoney } from "@/lib/format";
import { exploreSerp, serpapiProvider, type ExploreLead } from "@/lib/providers/serpapi";
import { rateLimit } from "@/lib/rate-limit";
import { DEPTHS, LENGTHS, huntInputs, nextDepth, parseSurprise, rankByPrice } from "@/lib/surprise";
import type { SearchInput } from "@/lib/types";
import { budgetFor, usageLedger } from "@/lib/usage/ledger";

export const metadata: Metadata = {
  title: "Surprise me",
  description: "Anywhere in the world. Let the price decide: the cheapest destinations from your airport, ranked by price alone.",
  robots: { index: false, follow: false },
};

// Demo mode only (no live source configured): clearly labelled sample destinations so the page can be tried.
const SAMPLE = (start: string, adults: number, currency: string): ExploreLead[] =>
  ([["PHX", "Phoenix", "United States", 79], ["MIA", "Miami", "United States", 98], ["IST", "Istanbul", "Türkiye", 289], ["LIS", "Lisbon", "Portugal", 315], ["GRU", "São Paulo", "Brazil", 329], ["CUN", "Cancún", "Mexico", 341]] as const).map(
    ([destination, name, country, price], i) => {
      const d = new Date(Date.parse(`${start}T00:00:00Z`) + (3 + i) * 86_400_000);
      return { destination, name, country, departDate: d.toISOString().slice(0, 10), returnDate: new Date(d.getTime() + 4 * 86_400_000).toISOString().slice(0, 10), price: price * adults, currency, stops: i % 2, durationMinutes: 180 + i * 90, airline: "Sample Air" };
    },
  );

/** Runs the month searches (each cached 30 min) and reports how many were new paid requests vs reused. */
async function hunt(searched: SearchInput[]) {
  const started = Date.now();
  const results = await Promise.allSettled(searched.map((input) => exploreSerp(input, AbortSignal.timeout(20_000))));
  const lists = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const errors = results.flatMap((r) => (r.status === "rejected" ? [r.reason instanceof Error ? r.reason.message : "Google Flights Explore did not respond"] : []));
  // An empty month has no lead to read seenAt from; count it as new (the conservative side for the budget display).
  const fresh = lists.filter((l) => !l[0]?.seenAt || Date.parse(l[0].seenAt) >= started - 1000).length;
  return { lists, errors, fresh, reused: lists.length - fresh };
}

export default async function SurprisePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const parsed = parseSurprise(raw, (c) => !!airports.get(c));

  let body: React.ReactNode = null;
  if (parsed.ok) {
    const p = parsed.plan;
    const { searched, remaining } = huntInputs(p);
    const live = serpapiProvider.configured();
    const session = await getSession();
    const who = session?.user.id ?? (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
    // Each searched month may be a paid request: count months, per visitor and site-wide, on top of the provider's daily budget.
    const limit = [rateLimit(`search:${who}`, 20, 60_000), ...searched.flatMap(() => [rateLimit(`surprise:${who}`, 8, 60 * 60_000), rateLimit("surprise:all", 30, 60 * 60_000)])].find((l) => !l.ok) ?? { ok: true, retryAfterS: 0 };
    const { lists, errors, fresh, reused } = !limit.ok
      ? { lists: [] as ExploreLead[][], errors: [] as string[], fresh: 0, reused: 0 }
      : live ? await hunt(searched) : { lists: [SAMPLE(p.months[0].start, p.adults, p.currency)], errors: [], fresh: 0, reused: 0 };
    const leads = rankByPrice(lists);
    const usage = live ? (await usageLedger().load().then(() => usageLedger().summary().find((s) => s.provider === "serpapi")).catch(() => undefined)) : undefined;
    const { daily } = budgetFor("serpapi");
    const covered = p.months.slice(0, searched.length);
    const more = nextDepth(p);
    const origin = airports.get(p.origin);
    const searchBase = { origin: p.origin, adults: String(p.adults), cabin: p.cabin, currency: p.currency, market: p.market, ...(p.directOnly ? { direct: "1" } : {}) };
    const query = new URLSearchParams(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== ""));

    body = (
      <div className="grid gap-4">
        {!limit.ok && <Notice tone="warning">Hunt limit reached for now (each month searched uses the shared flight-data budget). Please try again in {Math.ceil(limit.retryAfterS / 60)} min.</Notice>}
        {!live && (
          <Notice tone="warning">
            <strong>Sample data.</strong> No live flight source is configured, so these destinations and prices are made up for demonstration and cannot be booked.
          </Notice>
        )}
        {errors.map((e, i) => <Notice key={i} tone="warning">Part of the hunt failed: {e}.</Notice>)}
        {limit.ok && (
          <div className="grid gap-1 rounded-2xl border border-line bg-surface px-4 py-3 text-sm" data-testid="hunt-coverage">
            <p>
              <strong>{leads.length ? `Cheapest among ${leads.length} destinations` : "No destinations found"}</strong> from {origin?.kind === "metro" ? `${origin.city} (all airports)` : (origin?.name ?? p.origin)},
              {" "}{covered.length ? `departing ${formatDate(covered[0].start)} – ${formatDate(covered.at(-1)!.end)}` : ""}{p.oneWay ? ", one way" : `, ${LENGTHS[p.length].label.toLowerCase()}, round trip`}
              {p.maxPrice ? `, up to ${formatMoney(p.maxPrice, p.currency)}` : ""}.
            </p>
            <p className="text-xs text-muted">
              {live
                ? `Source: Google Flights Explore, which lists the destinations Google shows on its map from your airport, not every airport in the world. ${DEPTHS[p.depth].label}: ${lists.length} of ${searched.length} month${searched.length > 1 ? "s" : ""} searched (${fresh} new search${fresh === 1 ? "" : "es"}, ${reused} reused from the last 30 minutes${errors.length ? `, ${errors.length} failed` : ""})${remaining ? `; ${remaining} more month${remaining > 1 ? "s" : ""} of your window not searched yet` : ""}.${usage && daily ? ` Site-wide flight-data budget: ${Math.max(0, daily - usage.today)} of ${daily} searches left today.` : ""}`
                : "Sample hunt: no searches were made."}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {more && (
                <Link href={`/surprise?${new URLSearchParams({ ...Object.fromEntries(query), depth: more })}`} rel="nofollow" className="inline-flex min-h-11 items-center rounded-full bg-accent px-4 text-sm font-semibold text-[#021022] hover:brightness-110">
                  Keep hunting: add {DEPTHS[more].months - searched.length} more month{DEPTHS[more].months - searched.length > 1 ? "s" : ""} (up to {DEPTHS[more].months - searched.length} search{DEPTHS[more].months - searched.length > 1 ? "es" : ""})
                </Link>
              )}
              <CopyLinkButton path={`/surprise?${query}`} label="Share this hunt" />
            </div>
          </div>
        )}
        {limit.ok && <SurpriseResults leads={leads} homeCountry={origin?.country} adults={p.adults} searchBase={searchBase} sample={!live} />}
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <section className="glass relative overflow-hidden rounded-3xl p-5 sm:p-8">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_0%,rgb(0_191_255/.25),transparent_60%)]" />
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-strong">Don&apos;t know where to go?</p>
        <h1 className="mt-1 font-display text-4xl font-bold italic tracking-tight sm:text-5xl">Surprise me.</h1>
        <p className="mt-1 text-lg text-muted">Anywhere in the world. Let the price decide.</p>
        <div className="mt-5">
          {/* Validated values, so resubmitting never silently changes the search. */}
          <SurpriseForm
            initial={parsed.ok
              ? { origin: parsed.plan.origin, window: parsed.plan.window, length: parsed.plan.length, depth: parsed.plan.depth, adults: String(parsed.plan.adults), cabin: parsed.plan.cabin, currency: parsed.plan.currency, market: parsed.plan.market, maxPrice: parsed.plan.maxPrice ? String(parsed.plan.maxPrice) : undefined, oneWay: parsed.plan.oneWay ? "1" : undefined, direct: parsed.plan.directOnly ? "1" : undefined }
              : { origin: typeof raw.origin === "string" ? raw.origin : undefined, originError: parsed.error }}
          />
        </div>
      </section>
      {body}
      {!parsed.ok && (
        <p className="text-sm text-muted">
          Pick your departure airport and press <strong>Hunt the world</strong>. Results are ranked by price alone, cheapest first: no popularity boosts, no forced variety, domestic and international side by side.
        </p>
      )}
    </div>
  );
}
