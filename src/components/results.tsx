"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { refreshOffer, saveDeal } from "@/app/actions";
import { DATA_KIND_HEADING, PRICE_COVERAGE_LABEL, groupComparable, hasPriceEvidence, hasProtectedConnectionEvidence, isCurrentQuote, priceCoverageOf } from "@/lib/deals/compare";
import { priceRibbonFor } from "@/lib/deals/ribbon";
import { VALUE_CURRENCIES, VALUE_PER_EXTRA_HOUR, VALUE_PER_STOP, valueScores } from "@/lib/deals/value";
import { formatDuration, formatMoney, isStale } from "@/lib/format";
import { MARKET_LABELS, type Deal, type GroupSummary, type Market } from "@/lib/types";
import { ActionForm, Submit } from "./action-form";
import { AirlineCheck } from "./airline-check";
import { DealCard, priceLabel } from "./deal-card";
import { FareSummaryBar, type FareSummary } from "./fare-summary-bar";
import { SplitCheck } from "./split-check";
import { AirportCompare, PriceCalendar } from "./trip-insights";
import { EmptyState, input } from "./ui";

type Sort = "price" | "value" | "duration" | "depart" | "notable";

export interface SignedDeal {
  deal: Deal;
  token: string;
  /** Same outbound flights priced in the comparison market. */
  twin?: { token: string; price: number; market: Market };
  /** Set when this fare was only found in the comparison market. */
  onlyIn?: Market;
}

/** Short phone label that mirrors `DataKindBadge`: never softer than the card's own badge. */
function shortKindLabel(deal: Deal): string {
  if (deal.dataKind === "sample") return "Sample data, not a real fare";
  if (deal.dataKind === "test") return "Sandbox, not a real price";
  if (deal.dataKind === "cached") return "Cached price, may have changed";
  if (!isCurrentQuote(deal)) return "Unverified price lead";
  return isStale(deal.fetchedAt) ? "Stale: re-check price" : "Live offer";
}

const compact = `${input} w-auto min-h-11 py-2`;

function SaveControls({ token, groups }: { token: string; groups: GroupSummary[] }) {
  return (
    <ActionForm action={saveDeal} hidden={{ token }} className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`g-${token.slice(-8)}`}>
        Save to
      </label>
      <select id={`g-${token.slice(-8)}`} name="groupId" className={compact} defaultValue="">
        <option value="">My shortlist (private)</option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            Share to {g.name}
          </option>
        ))}
      </select>
      <Submit variant="secondary" pendingLabel="Saving…">Save</Submit>
    </ActionForm>
  );
}

/** Headline answers for the most trustworthy comparable group (same data kind and currency). */
function Highlights({ items, onPick, active }: { items: SignedDeal[]; onPick: (k: "price" | "nonstop" | "duration") => void; active: string }) {
  const top = groupComparable(items, (a, b) => a.priceTotal - b.priceTotal)[0];
  if (!top) return null;
  const deals = top.items.map((i) => i.deal).filter((d) => hasPriceEvidence(d) && hasProtectedConnectionEvidence(d) && priceCoverageOf(d) !== "unknown");
  if (deals.length < 2) return null;
  const cheapest = deals[0];
  const nonstop = deals.find((d) => d.stops === 0);
  const fastest = [...deals].filter((d) => d.durationMinutes).sort((a, b) => a.durationMinutes! - b.durationMinutes!)[0];
  const priceKind = top.priceCoverage === "all_in" ? "all-in total" : "fare price";
  const tiles = [
    { k: "price" as const, title: top.priceCoverage === "all_in" ? "Cheapest all-in" : "Cheapest fare", deal: cheapest, note: `lowest ${priceKind} among checked results` },
    { k: "nonstop" as const, title: "Cheapest nonstop", deal: nonstop, note: nonstop ? nonstop.carrier ?? "" : "none found" },
    { k: "duration" as const, title: "Fastest", deal: fastest, note: fastest ? formatDuration(fastest.durationMinutes) ?? "" : "" },
  ].filter((t) => t.deal || t.k === "nonstop");
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label={`Highlights from ${DATA_KIND_HEADING[top.dataKind].toLowerCase()}`}>
      {tiles.map((t) => (
        <button
          key={t.k}
          type="button"
          disabled={!t.deal}
          aria-pressed={active === t.k}
          onClick={() => onPick(t.k)}
          className={`min-h-11 rounded-2xl border p-3 text-left transition-colors disabled:opacity-60 ${active === t.k ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-muted/50"}`}
        >
          <span className="block text-xs font-semibold text-muted">{t.title}</span>
          <span className="block text-lg font-bold tracking-tight sm:text-xl">{t.deal ? formatMoney(t.deal.priceTotal, t.deal.currency) : "—"}</span>
          <span className="block truncate text-xs text-muted">{t.note}</span>
        </button>
      ))}
    </div>
  );
}

// Phones (Figma 5:300) show the fares first and the calendar/airport comparison after them. The block is rendered once, in
// the DOM position that matches what is on screen, so keyboard focus follows the visual order. The server snapshot is the
// desktop order; on a phone it moves after hydration.
const PHONE_QUERY = "(max-width: 767.98px)";
function usePhone() {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(PHONE_QUERY);
      m.addEventListener("change", notify);
      return () => m.removeEventListener("change", notify);
    },
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

export function Results({ items, groups, signedIn, loginHref }: { items: SignedDeal[]; groups: GroupSummary[]; signedIn: boolean; loginHref: string }) {
  const phone = usePhone();
  const [sort, setSort] = useState<Sort>("price");
  const [maxStops, setMaxStops] = useState<number>(9);
  const [provider, setProvider] = useState("all");
  const [dest, setDest] = useState("all");
  const [airline, setAirline] = useState("all");
  const [day, setDay] = useState("all");
  const [route, setRoute] = useState("all");
  // Calendar and airport comparison only use the most trustworthy comparable group (same data kind + currency).
  const top = useMemo(() => groupComparable(items, (a, b) => a.priceTotal - b.priceTotal)[0], [items]);
  const topDeals = useMemo(() => top?.items.map((i) => i.deal).filter((d) => hasPriceEvidence(d) && hasProtectedConnectionEvidence(d)) ?? [], [top]);

  const providers = useMemo(() => [...new Set(items.map((i) => i.deal.providerName))], [items]);
  const dests = useMemo(() => [...new Set(items.map((i) => i.deal.destination))].sort(), [items]);
  const airlines = useMemo(() => [...new Set(items.map((i) => i.deal.carrier).filter((c): c is string => !!c))].sort(), [items]);

  const shown = useMemo(() => {
    const list = items.filter(
      ({ deal: d }) =>
        d.stops <= maxStops &&
        (provider === "all" || d.providerName === provider) &&
        (dest === "all" || d.destination === dest) &&
        (airline === "all" || d.carrier === airline) &&
        (day === "all" || d.departDate === day) &&
        (route === "all" || `${d.origin}-${d.destination}` === route),
    );
    const value = sort === "value" ? valueScores(list.map((i) => i.deal)) : undefined;
    const key: Record<Sort, (d: Deal) => number> = {
      price: (d) => d.priceTotal,
      value: (d) => value?.get(d.id) ?? d.priceTotal,
      duration: (d) => d.durationMinutes ?? Infinity,
      depart: (d) => Date.parse(`${d.departDate}T${d.departTime ?? "00:00"}`),
      notable: (d) => -(d.notable?.percentBelow ?? -1),
    };
    // Prices are only ranked against the same currency and data kind.
    return groupComparable(list, (a, b) => {
      const x = key[sort](a), y = key[sort](b);
      return x === y ? a.priceTotal - b.priceTotal : x < y ? -1 : 1;
    });
  }, [items, sort, maxStops, provider, dest, airline, day, route]);
  const shownCount = shown.reduce((n, g) => n + g.items.length, 0);
  const summaries: FareSummary[] = shown.flatMap((g) =>
    g.items.map(({ deal }) => ({
      id: deal.id,
      title: `${deal.origin} → ${deal.destination}${deal.carrier ? ` · ${deal.carrier}` : ""}`,
      price: deal.priceTotal,
      currency: deal.currency,
      priceLabel: priceLabel(deal),
      kindLabel: shortKindLabel(deal),
      travellers: deal.adults,
      actionLabel: deal.provider === "serpapi" ? "Check airline booking" : "Check current price",
      approx: Boolean(deal.priceIsEstimate && deal.provider !== "serpapi"),
    })),
  );
  const highlight = sort === "duration" ? "duration" : sort === "price" ? (maxStops === 0 ? "nonstop" : "price") : "";

  const reset = () => {
    setMaxStops(9);
    setProvider("all");
    setDest("all");
    setAirline("all");
    setDay("all");
    setRoute("all");
  };

  const insights = top && (
    <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr] lg:items-start">
      <PriceCalendar deals={topDeals} kind={top.dataKind} currency={top.currency} selected={day} onSelect={setDay} />
      <AirportCompare deals={topDeals} kind={top.dataKind} currency={top.currency} selected={route} onSelect={setRoute} />
    </div>
  );

  return (
    <section aria-label="Results" className="grid gap-4">
      <Highlights
        items={items}
        active={highlight}
        onPick={(k) => {
          setSort(k === "duration" ? "duration" : "price");
          setMaxStops(k === "nonstop" ? 0 : 9);
        }}
      />

      {!phone && insights}

      {/* Phones: one scrollable row so the first fare reaches the first screen; every filter stays reachable. */}
      <div className="flex flex-wrap items-center gap-2 text-sm max-md:-mx-4 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-4 max-md:pb-1 max-md:[&>*]:shrink-0">
        <label className="flex items-center gap-2">
          <span className="text-muted">Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={compact}>
            <option value="price">Lowest price</option>
            {VALUE_CURRENCIES.has(items[0]?.deal.currency ?? "") && <option value="value">Best value</option>}
            <option value="duration">Shortest</option>
            <option value="depart">Earliest departure</option>
            <option value="notable">Most below similar</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-muted">Stops</span>
          <select value={maxStops} onChange={(e) => setMaxStops(Number(e.target.value))} className={compact}>
            <option value={9}>Any</option>
            <option value={0}>Nonstop</option>
            <option value={1}>≤ 1 stop</option>
          </select>
        </label>
        {airlines.length > 1 && (
          <label className="flex items-center gap-2">
            <span className="text-muted">Airline</span>
            <select value={airline} onChange={(e) => setAirline(e.target.value)} className={compact}>
              <option value="all">All</option>
              {airlines.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
        )}
        {dests.length > 1 && (
          <label className="flex items-center gap-2">
            <span className="text-muted">To</span>
            <select value={dest} onChange={(e) => setDest(e.target.value)} className={compact}>
              <option value="all">All</option>
              {dests.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
        )}
        {providers.length > 1 && (
          <label className="flex items-center gap-2">
            <span className="text-muted">Source</span>
            <select value={provider} onChange={(e) => setProvider(e.target.value)} className={compact}>
              <option value="all">All</option>
              {providers.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        )}
        <p className="ml-auto text-muted" aria-live="polite">
          {shownCount} of {items.length} fares
        </p>
      </div>

      {sort === "value" && (
        <p className="text-sm text-muted">
          Ranks by price plus {formatMoney(VALUE_PER_EXTRA_HOUR, items[0]?.deal.currency ?? "USD")} per extra hour and {formatMoney(VALUE_PER_STOP, items[0]?.deal.currency ?? "USD")} per stop, for your party. A rule of thumb, not a saving.
        </p>
      )}

      {!signedIn && (
        <p className="text-sm text-muted max-md:text-xs">
          <a href={loginHref} className="relative font-semibold text-accent-strong after:absolute after:inset-x-0 after:-inset-y-3.5 hover:underline">Sign in</a> to save fares or share them with a group.
        </p>
      )}

      {shownCount === 0 ? (
        <EmptyState title="No fares match these filters">
          <button type="button" onClick={reset} className="font-semibold text-accent-strong hover:underline">Clear filters</button> to see all {items.length} fares.
        </EmptyState>
      ) : (
        shown.map((group, groupIndex) => (
          <section key={group.key} aria-labelledby={`h-${group.key}`} className="grid gap-3">
            <h2 id={`h-${group.key}`} className={shown.length > 1 ? "text-sm font-semibold text-muted" : "sr-only"}>
              {DATA_KIND_HEADING[group.dataKind]} · {group.currency} · {PRICE_COVERAGE_LABEL[group.priceCoverage]}
              {shown.length > 1 && <span className="font-normal"> ({group.items.length}, compared only with each other)</span>}
            </h2>
            <ul className="grid gap-3 lg:grid-cols-2">
              {group.items.map(({ deal, token, twin, onlyIn }, i) => (
                <li key={deal.id} data-fare-id={deal.id}>
                  <DealCard
                    deal={deal}
                    ribbon={priceRibbonFor(deal, {
                      sortByPrice: sort === "price",
                      groupIndex,
                      itemIndex: i,
                      groupSize: group.items.length,
                      shownCount,
                      totalCount: items.length,
                    })}
                    aside={
                      deal.provider === "serpapi" && deal.dataKind === "live" ? (
                        <div className="grid gap-2">
                          {twin && (
                            <p className="text-xs text-muted" data-testid="twin-price">
                              Same outbound in {MARKET_LABELS[twin.market]} market: <span className="font-semibold text-ink">{formatMoney(twin.price, deal.currency)}</span>
                              {twin.price !== deal.priceTotal && ` (${twin.price < deal.priceTotal ? "−" : "+"}${formatMoney(Math.abs(twin.price - deal.priceTotal), deal.currency)})`} · search estimate
                            </p>
                          )}
                          {onlyIn && <p className="text-xs font-semibold text-muted">Found only in the {MARKET_LABELS[onlyIn]} market</p>}
                          <AirlineCheck key={token} token={token} currency={deal.currency} searchedPrice={deal.priceTotal} twin={twin} />
                          {deal.returnDate && <SplitCheck key={`split-${token}`} token={token} />}
                        </div>
                      ) : (
                        deal.provider === "duffel" && deal.dataKind === "live" && (
                          <ActionForm key={token} action={refreshOffer} hidden={{ token }}>
                            <Submit variant="secondary" data-fare-cta pendingLabel="Checking price…">Check current price</Submit>
                          </ActionForm>
                        )
                      )
                    }
                    footer={signedIn ? <SaveControls token={token} groups={groups} /> : undefined}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {phone && insights}
      {summaries.length > 0 && (
        <>
          <FareSummaryBar fares={summaries} />
          {/* Keeps the last fare clear of the floating summary bar on phones. */}
          <div aria-hidden className="h-24 md:hidden" />
        </>
      )}
    </section>
  );
}
