import type { Metadata } from "next";
import { after } from "next/server";
import { createAlert, saveSearch } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { SearchCoverage } from "@/components/provider-status";
import { Results } from "@/components/results";
import { SearchForm } from "@/components/search-form";
import { SearchPanel } from "@/components/search-panel";
import { RouteMap } from "@/components/route-map";
import { shell } from "@/components/search-shell";
import { Card, EmptyState, Notice, btn, input } from "@/components/ui";
import { getSession } from "@/lib/auth/session";
import { signToken } from "@/lib/auth/sign";
import { airports } from "@/lib/airports/server";
import { runSearch } from "@/lib/providers";
import { exploreSerp, serpapiProvider, type ExploreLead } from "@/lib/providers/serpapi";
import { Discovery } from "@/components/discovery";
import { pairMarkets } from "@/lib/deals/market-compare";
import { MarketComparison } from "@/components/market-comparison";
import { publishedRoute, publisherPost } from "@/lib/search/published-lead";
import { describeSearch, parseSearch, searchToParams } from "@/lib/search/schema";
import { formatDate, formatMoney } from "@/lib/format";
import { MARKET_LABELS } from "@/lib/types";
import { recordMatchingChecks } from "@/lib/tracking";
import { limitVisitor } from "@/lib/visitor";
import { withPhotos } from "@/lib/destinations/photos";
import { DateMatrix } from "@/components/date-matrix";
import { MAX_FLEX, cellKey, matrixCells, parseFlex, presetFlex, type Observation } from "@/lib/deals/date-matrix";
import { getObservation, obsKey } from "@/lib/observations";

export const metadata: Metadata = { title: "Search deals", robots: { index: false, follow: false } };

function PublishedSource({ source }: { source: string }) {
  return (
    <p className="text-sm text-muted">
      Published fares may have changed. <a href={source} className="underline">View the original post</a>
    </p>
  );
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string>;
  const source = publisherPost(raw.source);
  if (source && raw.lead) {
    const route = publishedRoute(raw.lead, airports);
    return (
      <div className="mx-auto grid max-w-3xl gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Check this trip</h1>
        <PublishedSource source={source} />
        <Card>
          <SearchForm initial={route} source={source} serverErrors={{
            origin: route.origin ? undefined : "Choose a departure airport for this lead.",
            to: route.to ? undefined : "Choose a destination airport for this lead.",
          }} />
        </Card>
      </div>
    );
  }
  const parsed = parseSearch(raw, new Date(), airports);
  const session = await getSession();

  if (!parsed.ok)
    return (
      <div className="mx-auto grid max-w-3xl gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Refine your search</h1>
        <Notice tone="warning">A few details need fixing before we can search.</Notice>
        <Card>
          <SearchForm initial={raw} serverErrors={parsed.errors} source={source} />
        </Card>
      </div>
    );

  const input_ = parsed.value;
  const limit = await limitVisitor("search", 20, 60_000);
  const query = searchToParams(input_).toString();
  const loginHref = `/login?next=${encodeURIComponent(`/search?${query}`)}`;

  const compare = input_.compareMarket;
  // Each market is its own cached search, so a plain search of either market reuses it.
  const base = { ...input_, compareMarket: undefined };
  const [outcome, outcomeB, groups] = limit.ok
    ? await Promise.all([
        runSearch(base),
        // Only SerpApi honours the market; other sources would just repeat the first search.
        compare ? runSearch({ ...base, market: compare }, [serpapiProvider]) : Promise.resolve(null),
        session ? session.store.listGroups() : Promise.resolve([]),
      ])
    : [null, null, []];
  // Counts as a check of any saved search/alert with the same parameters (price history + notifications).
  if (session && outcome) after(() => recordMatchingChecks(session.store, base, outcome.deals).catch((e) => console.error("[tracking]", e)));
  // "Anywhere" with the live source: one cached Google Explore request for destination ideas.
  const anywhere = input_.destinations[0] === "ANY";
  const explored: { leads: ExploreLead[] } | { error: string } | null =
    limit.ok && anywhere && serpapiProvider.configured()
      ? await exploreSerp(input_, AbortSignal.timeout(20_000)).then(
          (leads) => ({ leads }),
          (e: unknown) => ({ error: e instanceof Error ? e.message : "Google Flights Explore could not run this search" }),
        )
      : null;
  const leads = explored && "leads" in explored ? withPhotos(explored.leads) : null;
  const exploreError = explored && "error" in explored ? explored.error : null;
  const pairing = outcome && outcomeB ? pairMarkets(outcome.deals, outcomeB.deals) : null;
  // Signed so the save action can trust what it stores (no fabricated fares).
  const sign = (deal: (typeof outcome & {})["deals"][number]) => signToken("deal", JSON.stringify(deal));
  const items = [
    ...(outcome?.deals.map((deal) => {
      const twin = pairing?.twins.get(deal);
      return { deal, token: sign(deal), twin: twin && { token: sign(twin), price: twin.priceTotal, market: compare! } };
    }) ?? []),
    ...(pairing?.onlyOther.map((deal) => ({ deal, token: sign(deal), onlyIn: compare })) ?? []),
  ];
  // Date grid for exact trips to one place: seeded only with prices already seen (no searches spent here).
  const matrixOk = input_.dateMode === "exact" && input_.destinations.length === 1 && !anywhere && !compare;
  const today = new Date().toISOString().slice(0, 10);
  const flexParam = parseFlex(raw.flex);
  const seenObs: Record<string, Observation> = {};
  if (matrixOk && outcome)
    for (const c of matrixCells(input_.departDate!, input_.returnDate, presetFlex(MAX_FLEX, "both"), today)) {
      const o = getObservation(obsKey(base, c.depart, c.ret));
      if (o) seenObs[cellKey(c)] = o;
    }
  const lowest = outcome?.deals.find((d) => d.currency === input_.currency)?.priceTotal;
  const chosen = [input_.origin, ...input_.destinations.filter((d) => d !== "ANY")];
  const unknown = chosen.filter((c) => !airports.get(c));
  const label = (c: string) => {
    const p = airports.get(c);
    if (!p) return c;
    return p.kind === "metro" ? `${p.city}, all airports (${c}: ${p.airports!.join(", ")})` : `${p.name} (${c})`;
  };

  const city = (c: string) => airports.get(c)?.city ?? c;
  const homeCountry = airports.get(input_.origin)?.country;
  // "Oranjestad, Aruba": add the country only when it differs from the origin's.
  const destTitle = (c: string) => {
    const p = airports.get(c);
    if (!p || !p.country || p.country === homeCountry || p.country === p.city) return city(c);
    return `${p.city}, ${p.country}`;
  };
  // Regular fare results are not region-filtered, so the title stays "Anywhere"; the region shows in the discovery heading.
  const toTitle = input_.destinations[0] === "ANY" ? "Anywhere" : input_.destinations.map(destTitle).join(" · ");
  const tripChips = [
    input_.dateMode === "exact"
      ? `${formatDate(input_.departDate!)}${input_.returnDate ? ` – ${formatDate(input_.returnDate)}` : ""}`
      : `${formatDate(input_.windowStart!)} – ${formatDate(input_.windowEnd!)}${input_.oneWay ? "" : ` · ${input_.tripMin}–${input_.tripMax} nights`}`,
    input_.oneWay ? "One-way" : "Round trip",
    `${input_.adults} ${input_.adults > 1 ? "adults" : "adult"}`,
    input_.cabin.replace("_", " ").replace(/^\w/, (x) => x.toUpperCase()),
    `Market: ${MARKET_LABELS[input_.market ?? "us"]}${compare ? ` vs ${MARKET_LABELS[compare]}` : ""}`,
    `Currency: ${input_.currency}`,
    ...(input_.directOnly ? ["Nonstop only"] : []),
    ...(input_.maxPrice ? [`Under ${formatMoney(input_.maxPrice, input_.currency)}`] : []),
  ];

  const dest = input_.destinations.filter((d) => d !== "ANY");
  const nonstop = outcome?.deals.filter((d) => d.stops === 0).length ?? 0;

  return (
    <div className={shell.root}>
      {/* At xl the header wrappers dissolve (display: contents) so the search panel can become the left column. */}
      <div className="grid gap-3 xl:contents">
        <div className="flex flex-wrap items-start justify-between gap-3 xl:contents">
          <div className={`min-w-0 ${shell.title}`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Flights</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {city(input_.origin)} <span aria-label="to" className="text-accent">→</span> {toTitle}
            </h1>
          </div>
          <SearchPanel
            className={`w-full sm:w-auto sm:max-w-xl [&[open]]:w-full ${shell.panel}`}
            summary={<summary className={`${btn.secondary} cursor-pointer list-none xl:hidden`}>Edit search</summary>}
          >
            <Card className="mt-3 xl:mt-0 xl:rounded-panel">
              <h2 className="mb-4 hidden text-title xl:block">Search</h2>
              {/* Keyed by the query: after the date grid strips ?flex or a cell link changes dates, the form must not resubmit stale values. */}
              <SearchForm key={query} initial={raw} source={source} />
            </Card>
          </SearchPanel>
        </div>
        <div className={`grid gap-3 ${shell.meta}`}>
          <ul className="flex flex-wrap gap-1.5" aria-label="Search details">
            {tripChips.map((c) => (
              <li key={c} className="rounded-full border border-line bg-surface px-3 py-1 text-sm">{c}</li>
            ))}
          </ul>
          <p className="text-xs text-muted" data-testid="searched-places">
            From {label(input_.origin)} to {input_.destinations[0] === "ANY" ? "anywhere" : input_.destinations.map(label).join("; ")}
          </p>
          {source && <PublishedSource source={source} />}
        </div>
      </div>

      <div className={shell.main}>
        {session && limit.ok && (
          <div className="grid gap-3 md:grid-cols-2">
            <Card>
              <ActionForm action={saveSearch} hidden={{ query }} className="grid gap-2">
                <p className="text-sm font-semibold">Save this search</p>
                <div className="flex flex-wrap gap-2">
                  <label className="sr-only" htmlFor="ss-name">Name</label>
                  <input id="ss-name" name="name" maxLength={80} placeholder="e.g. Spring weekend" className={`${input} min-w-0 flex-1`} />
                  <label className="sr-only" htmlFor="ss-group">Where</label>
                  <select id="ss-group" name="groupId" defaultValue="" className={`${input} w-auto`}>
                    <option value="">Private</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  <Submit variant="secondary">Save</Submit>
                </div>
              </ActionForm>
            </Card>
            <Card>
              <ActionForm action={createAlert} hidden={{ query, name: describeSearch(input_).slice(0, 80) }} className="grid gap-2">
                <p className="text-sm font-semibold">Price alert</p>
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="al-max" className="text-sm text-muted">
                    Tell me when under
                  </label>
                  <input id="al-max" name="maxPrice" type="number" min={1} inputMode="decimal" required defaultValue={lowest ? Math.floor(lowest * 0.9) : ""} className={`${input} w-28`} />
                  <span className="text-sm">{input_.currency}</span>
                  <Submit variant="secondary">Create alert</Submit>
                </div>
                <p className="text-xs text-muted">Check alerts any time from Saved; target hits show there as notifications. No background checks or email.</p>
              </ActionForm>
            </Card>
          </div>
        )}

        {!limit.ok ? (
          <Notice tone="warning">You&apos;re searching very quickly. Please wait {limit.retryAfterS}s and try again.</Notice>
        ) : (
          <>
            {outcome!.demo && (
              <Notice tone="warning">
                <strong>Sample data.</strong> No real provider is configured, so these fares are generated for demonstration and cannot be booked.
              </Notice>
            )}
            {unknown.length > 0 && (
              <Notice tone="warning">
                {unknown.join(", ")} {unknown.length === 1 ? "isn't" : "aren't"} in our airport list, so {unknown.length === 1 ? "it was" : "they were"} searched exactly as entered. Pick from the
                suggestions in Edit search to be sure.
              </Notice>
            )}
            {exploreError && <Notice tone="warning">Destination ideas are unavailable right now: {exploreError}.</Notice>}
            {leads && (leads.length || input_.region) ? (
              <Discovery
                leads={leads}
                homeCountry={homeCountry}
                query={query}
                region={input_.region}
                adults={input_.adults}
                monthNote={input_.dateMode === "flexible" ? `trips starting ${formatDate(input_.windowStart!)} – ${formatDate(input_.windowEnd!)} (Google Explore looks at the first month of your window)` : undefined}
                searchBase={Object.fromEntries([...new URLSearchParams(query)].filter(([k]) => !["to", "dateMode", "depart", "return", "from", "until", "tripMin", "tripMax", "oneWay", "compare"].includes(k)))}
              />
            ) : null}
            {outcome!.notices.filter((n) => !(leads && (leads.length || input_.region) && n.provider === serpapiProvider.name)).map((n, i) => (
              <Notice key={i} tone={n.level}>
                {n.message}
              </Notice>
            ))}
            {outcomeB?.notices.map((n, i) => (
              <Notice key={`b${i}`} tone={n.level}>
                {MARKET_LABELS[compare!]} market: {n.message}
              </Notice>
            ))}
            {outcomeB && pairing && (
              <MarketComparison a={input_.market ?? "us"} b={compare!} outcomeB={outcomeB} twins={pairing.twins} onlyA={pairing.onlyPrimary.length} onlyB={pairing.onlyOther.length} currency={input_.currency} />
            )}
            {matrixOk && outcome && (
              <DateMatrix query={query} depart={input_.departDate!} ret={input_.returnDate} today={today} initialObs={seenObs} initialFlex={flexParam} autoCheck={!!flexParam} />
            )}
            {items.length ? (
              <>
                <Results items={items} groups={groups} signedIn={!!session} loginHref={loginHref} />
                <SearchCoverage coverage={outcome!.coverage} />
                <p className="text-xs text-muted">
                  “Below similar results” compares a fare with the median of comparable fares in <em>this</em> search (same route, trip type and currency, at least 5 fares).
                  It is not a historical price claim. Prices and availability can change at any time; confirm on the booking site.
                </p>
              </>
            ) : leads && (leads.length || input_.region) ? null : (
              <>
                <EmptyState title="No fares found">
                  Try a wider date window, more destinations, “Anywhere”, or remove the budget and nonstop-only filters.
                </EmptyState>
                <SearchCoverage coverage={outcome!.coverage} />
              </>
            )}
          </>
        )}
      </div>

      <aside aria-label="Trip overview" className={shell.rail}>
        <RouteMap
          from={{ code: input_.origin, city: city(input_.origin) }}
          to={dest[0] ? { code: dest[0], city: city(dest[0]) } : null}
          extra={Math.max(0, dest.length - 1)}
        />
        <Card className="rounded-panel">
          <h2 className="text-title">This search</h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-body">
            {tripChips.slice(0, 4).map((c, i) => (
              <div key={c} className={`min-w-0 ${i === 0 ? "col-span-2" : ""}`}>
                <dt className="text-label text-muted">{["Dates", "Trip", "Travellers", "Cabin"][i]}</dt>
                <dd className="truncate">{c}</dd>
              </div>
            ))}
          </dl>
          {outcome && limit.ok && (
            <p className="mt-4 border-t border-line pt-3 text-label text-muted">
              {outcome.deals.length} {outcome.deals.length === 1 ? "fare" : "fares"} in these results{nonstop > 0 ? ` · ${nonstop} nonstop` : ""}
            </p>
          )}
        </Card>
      </aside>
    </div>
  );
}
