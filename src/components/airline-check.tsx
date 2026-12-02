"use client";

import { useActionState, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { refreshCheckout, checkAirlineBooking, checkTwinBooking, type BookingCheckState, type TwinCheckState } from "@/app/actions";
import type { BookingCheck, BookingOption } from "@/lib/providers/serpapi";
import { groupBookingOptions } from "@/lib/deals/booking-options";
import { handoffFor, tripSummary } from "@/lib/booking/airlines";
import { compareBookingChecks } from "@/lib/deals/market-compare";
import { MARKET_LABELS, type Market } from "@/lib/types";
import { formatDuration, formatMoney, perTravellerAverage, timeAgo } from "@/lib/format";
import { Submit } from "./action-form";
import { btn, Notice } from "./ui";

// Must match GOOGLE_BOOKING_URL in lib/providers/serpapi.ts (server-only module, so not imported here).
const GOOGLE_BOOKING_URL = "https://www.google.com/travel/clk/f";

function ReturnPicker({ state, token, action, currency, searchedPrice }: { state: BookingCheckState; token: string; action: (f: FormData) => void; currency: string; searchedPrice: number }) {
  const returns = state.returns!;
  const lowest = returns[0].price;
  const change = lowest - searchedPrice;
  return (
    <div className="grid gap-2 rounded-xl border border-line bg-canvas/60 p-3 text-sm" data-testid="return-picker">
      <p className="font-semibold">Pick your return flight</p>
      <p className="text-xs text-muted">Round-trip totals for your party with this outbound, from Google Flights via SerpApi.</p>
      {change !== 0 && (
        <Notice tone="warning">
          Price changed since search: {formatMoney(searchedPrice, currency)} → now from {formatMoney(lowest, currency)} ({change > 0 ? "+" : "−"}{formatMoney(Math.abs(change), currency)}).
        </Notice>
      )}
      <ul className="grid gap-2">
        {returns.map((r) => {
          const picked = r.token === state.picked;
          const first = r.segments[0];
          const last = r.segments.at(-1)!;
          const stops = r.segments.length - 1;
          return (
            <li key={r.token}>
              <form action={action} className={`flex flex-wrap items-center gap-2 rounded-xl p-2 ${picked ? "bg-accent-soft ring-1 ring-accent" : "bg-surface"}`}>
                <input type="hidden" name="token" value={token} />
                <input type="hidden" name="ret" value={r.token} />
                <div className="min-w-[12rem] flex-1">
                  <p className="font-medium">
                    {first.from} {first.depart.slice(11)} → {last.to} {last.arrive}
                    <span className="font-normal text-muted"> · {stops ? `${stops} stop${stops > 1 ? "s" : ""}` : "Nonstop"}{r.durationMinutes ? ` · ${formatDuration(r.durationMinutes)}` : ""}</span>
                  </p>
                  <p className="text-xs text-muted">{r.segments.map((s) => `${s.flight} (${s.airline})`).join(" · ")}</p>
                </div>
                <div className="ml-auto flex items-center gap-2 text-right">
                  <div>
                    <p className="font-semibold">{formatMoney(r.price, currency)}</p>
                    <p className="text-xs text-muted">{r.price === lowest ? "lowest" : `+${formatMoney(r.price - lowest, currency)}`}</p>
                  </div>
                  {picked ? <span className="text-xs font-semibold text-accent-strong">Selected</span> : <Submit variant="secondary" pendingLabel="Checking…">Pick</Submit>}
                </div>
              </form>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <span aria-hidden className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-bold ${ok ? "bg-success text-[#021022]" : "bg-amber-400 text-[#021022]"}`}>{ok ? "✓" : "!"}</span>
      <span><span className="sr-only">{ok ? "Confirmed: " : "Not confirmed: "}</span>{children}</span>
    </li>
  );
}

// In-app (Facebook, Instagram, Line, Android WebView) and automated browsers, which some airline sites block.
const EMBEDDED_UA = /\bwv\b|FBAN|FBAV|Instagram|Line\/|Electron|GSA\//i;
const noSubscribe = () => () => {};
const useEmbeddedBrowser = () => useSyncExternalStore(noSubscribe, () => navigator.webdriver || EMBEDDED_UA.test(navigator.userAgent), () => false);

/** What the airline link will do (from live click-throughs only), plus a fallback when checkout fails. */
function HandoffInfo({ o, check }: { o: BookingOption; check?: BookingCheck }) {
  const h = handoffFor(o.seller);
  const embedded = useEmbeddedBrowser();
  const [copied, setCopied] = useState("");
  const copy = (what: string, text: string) =>
    navigator.clipboard
      ? navigator.clipboard.writeText(text).then(() => setCopied(`${what} copied`), () => setCopied("Couldn't copy: select the text and copy it"))
      : setCopied("Couldn't copy: select the text and copy it");
  const flights = check?.segments.map((x) => x.flight).join(" · ");
  const seller = o.seller.replace(/\s*\(.*\)$/, "");
  return (
    <div className="mt-2 grid gap-1.5 text-left text-xs sm:max-w-xs">
      <p className="text-muted">
        {h.kind === "cart" && <><span className="font-semibold text-emerald-300">Usually a ready checkout.</span> In our test on {h.verifiedOn} this opened {seller}&apos;s checkout with the flights and fare selected; yours may differ.</>}
        {h.kind === "search" && <><span className="font-semibold text-amber-300">Prefilled search.</span> Opens {seller}&apos;s search for this route, dates and passengers{flights ? <>; pick <strong className="text-ink">{flights}</strong> there</> : ""}. Its price can differ.</>}
        {h.kind === "unverified" && <><span className="font-semibold text-ink">Not yet tested.</span> Opens {seller}&apos;s site via Google; it may show {seller}&apos;s search instead of a ready checkout.</>}
      </p>
      {(embedded || h.blocksEmbedded) && (
        <p className="text-amber-300">
          {h.blocksEmbedded ? `${seller}'s site blocked in-app and automated browsers in our tests.` : "This looks like an in-app browser, which some airline sites block."} If checkout won&apos;t load, open this page in Chrome, Safari or Edge.{" "}
          <button type="button" onClick={() => copy("Page link", location.href)} className="font-semibold underline">Copy page link</button>
        </p>
      )}
      <details>
        <summary className="inline-flex min-h-9 cursor-pointer items-center font-semibold text-accent-strong">Checkout not working?</summary>
        <div className="grid gap-1.5 pt-1 text-muted">
          <p>If the quote expired, use Refresh airline prices first. Otherwise copy the trip and search for it on {seller}&apos;s site:</p>
          {check && <pre className="whitespace-pre-wrap rounded-lg bg-canvas p-2 font-mono text-[11px] text-ink">{tripSummary(check, o)}</pre>}
          <div className="flex flex-wrap gap-2">
            {check && <button type="button" onClick={() => copy("Trip details", tripSummary(check, o))} className={btn.secondary}>Copy trip details</button>}
            {h.site && <a href={h.site} target="_blank" rel="noopener noreferrer" className={btn.ghost}>{seller}&apos;s website ↗<span className="sr-only"> (opens in a new tab; you will need to search again)</span></a>}
          </div>
        </div>
      </details>
      <p aria-live="polite" className={copied.startsWith("Couldn't") ? "text-amber-300" : "text-emerald-300"}>{copied}</p>
    </div>
  );
}

function CheckoutButton({ selection, seller, currency }: { selection: string; seller: string; currency: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState<{ selection: string; price: number }>();
  return <div className="mt-2">
    <button type="button" disabled={pending} className={btn.primary} onClick={async event => {
      const button = event.currentTarget;
      setPending(true);
      setError("");
      try {
        const result = await refreshCheckout(changed?.selection ?? selection);
        if (!button.isConnected) return;
        if ("error" in result) { setError(result.error); return; }
        if ("changed" in result) { setChanged({ selection: result.selection, price: result.changed }); return; }
        const form = document.createElement("form");
        form.method = "post";
        form.action = GOOGLE_BOOKING_URL;
        const field = document.createElement("input");
        field.type = "hidden";
        field.name = "u";
        field.value = result.handoff;
        form.append(field);
        document.body.append(form);
        form.submit();
        form.remove();
      } catch {
        setError("The fare could not be refreshed. Try again.");
      } finally { setPending(false); }
    }}>
      {pending ? "Rechecking fare…" : changed ? `Accept ${formatMoney(changed.price, currency)} and continue` : `Continue to ${seller}`}
    </button>
    {changed && <p role="status">The party price changed to {formatMoney(changed.price, currency)} before optional fees.</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

function FareOption({ o, currency, adults, handoffActive, expiresAt, onExpired, lowestComparable = false, check }: { o: BookingOption; currency: string; adults: number; handoffActive: boolean; expiresAt?: string; onExpired: () => void; lowestComparable?: boolean; check?: BookingCheck }) {
  const avg = perTravellerAverage(o.price, adults);
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-surface p-3 sm:p-4 ${lowestComparable ? "border-accent/50" : "border-line"}`}>
      <div className="flex min-w-[14rem] flex-1 gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-soft font-display text-sm font-bold italic text-accent-strong">{o.seller.slice(0, 2).toUpperCase()}</span>
        <div className="min-w-0">
        <p className="font-semibold">
          {o.seller}
          {o.fareBrand && <span className="font-normal text-muted"> · {o.fareBrand}</span>}
        </p>
        <ul className="mt-1 grid gap-0.5 text-xs text-muted">
          {[...(o.baggage.length ? o.baggage : ["Baggage allowance unconfirmed"]), ...(o.terms.length ? o.terms : ["Fare rules unconfirmed"])].map((t) => <li key={t}>· {t}</li>)}
        </ul>
        </div>
      </div>
      <div className="ml-auto text-right">
        <p className="font-display text-2xl font-bold tracking-tight">{formatMoney(o.price, currency)}</p>
        <p className="text-xs text-muted">party total incl. taxes, before bags</p>
        {lowestComparable && <p className="text-xs font-semibold text-accent-strong">Lowest with the same reported baggage policy</p>}
        {avg != null && <p className="text-xs text-muted">{formatMoney(avg, currency)} avg per traveller</p>}
        {o.handoffToken && handoffActive ? (
          <CheckoutButton key={o.handoffToken} selection={o.handoffToken} seller={o.seller} currency={currency} />
        ) : null}
        {o.handoffToken && handoffActive ? (
          <HandoffInfo o={o} check={check} />
        ) : (
          <p className="text-xs text-muted">
            {o.handoffToken ? "Quote expired — refresh before opening airline checkout" : o.phone ? `Phone booking: ${o.phone}` : "Online checkout link unavailable"}
          </p>
        )}
      </div>
    </div>
  );
}

/** Stamps receipt on this device's clock so a skewed PC clock can't extend or kill a quote's lifetime. */
function stamped<S>(fn: (prev: S, form: FormData) => Promise<S>) {
  return async (prev: S & { receivedAt?: number }, form: FormData) => ({ ...(await fn(prev, form)), receivedAt: Date.now() });
}

/** Handoff deadline for a booking check; expiry also re-checked when a background tab becomes visible. */
function useQuoteExpiry(c: BookingCheck | undefined, receivedAt: number | undefined) {
  const expiresAt = c && receivedAt ? new Date(receivedAt + Date.parse(c.expiresAt) - Date.parse(c.checkedAt)).toISOString() : undefined;
  const [expiredAt, setExpiredAt] = useState<string | null>(null);
  useEffect(() => {
    if (!expiresAt) return;
    const expire = () => Date.now() >= Date.parse(expiresAt) && setExpiredAt(expiresAt);
    // Background tabs throttle timers; re-check as soon as the tab is visible again.
    const timer = window.setTimeout(() => setExpiredAt(expiresAt), Math.max(0, Date.parse(expiresAt) - Date.now()));
    document.addEventListener("visibilitychange", expire);
    window.addEventListener("focus", expire);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", expire);
      window.removeEventListener("focus", expire);
    };
  }, [expiresAt]);
  return { expiresAt, expired: Boolean(expiresAt && expiredAt === expiresAt), expire: () => expiresAt && setExpiredAt(expiresAt) };
}

function MarketCompare({ token, twin, primary, primaryMarket, picked }: { picked?: string; token: string; twin: { token: string; market: Market }; primary: BookingCheck; primaryMarket: Market }) {
  const [state, action] = useActionState(stamped(checkTwinBooking), {} as TwinCheckState & { receivedAt?: number });
  const t = state.check;
  const { expiresAt, expired, expire } = useQuoteExpiry(t, state.receivedAt);
  const [la, lb] = [MARKET_LABELS[primaryMarket], MARKET_LABELS[twin.market]];
  const cmp = t && compareBookingChecks(primary, t);
  return (
    <div className="grid gap-2 border-t border-line pt-3" data-testid="market-compare">
      {(!t || expired) && (
        <form action={action}>
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="twin" value={twin.token} />
          {picked && <input type="hidden" name="ret" value={picked} />}
          <input type="hidden" name="flights" value={primary.segments.map((s) => s.flight).join()} />
          <Submit variant="secondary" pendingLabel={`Checking ${lb} market… (~10s)`}>{expired ? `Refresh ${lb} prices` : `Compare with ${lb} market`}</Submit>
          <p className="mt-1 text-xs text-muted">Checks these exact flights in the {lb} market, in {primary.currency}: up to 2 more searches.</p>
        </form>
      )}
      {state.error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{state.error}</p>}
      {cmp && !cmp.ok && <Notice tone="warning">Not compared: {cmp.why}.</Notice>}
      {t && cmp?.ok && (
        <>
          <p className="font-semibold">Same flights, {la} vs {lb} market</p>
          {expired && <Notice tone="warning">The {lb} quote expired. Refresh it before opening checkout.</Notice>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-muted">
                <tr><th className="py-1 pr-2 font-medium">Airline fare</th><th className="py-1 pr-2 text-right font-medium">{la}</th><th className="py-1 pr-2 text-right font-medium">{lb}</th><th className="py-1 font-medium">Result</th></tr>
              </thead>
              <tbody>
                {cmp.rows.map((r) => (
                  <tr key={r.seller + r.fareBrand} className="border-t border-line align-top">
                    <td className="py-1.5 pr-2">{r.seller}{r.fareBrand ? ` · ${r.fareBrand}` : ""}</td>
                    <td className="py-1.5 pr-2 text-right">{r.a ? formatMoney(r.a.price, primary.currency) : "—"}</td>
                    <td className="py-1.5 pr-2 text-right">{r.b ? formatMoney(r.b.price, primary.currency) : "—"}</td>
                    <td className="py-1.5">
                      {r.cheaper ? <span className="font-semibold text-accent-strong">Cheapest among checked sellers: {r.cheaper === "a" ? la : lb}</span> : r.comparable ? "Same price, same terms" : r.why}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">
            Party totals for {primary.adults} adult{primary.adults > 1 ? "s" : ""} incl. taxes, before bags. A market is named cheaper only for the same airline fare with identical reported baggage and fare terms. Agencies, phone-only quotes and bag fees are not included.
          </p>
          {groupBookingOptions(t.options).online.slice(0, 3).map((o, i) => (
            <FareOption key={i} o={{ ...o, seller: `${o.seller} (${lb} market)` }} currency={t.currency} adults={t.adults} handoffActive={!expired} expiresAt={expiresAt} onExpired={expire} check={t} />
          ))}
        </>
      )}
    </div>
  );
}

function CheckPanel({ token, currency, searchedPrice, twin, onReset }: { token: string; currency: string; searchedPrice: number; twin?: { token: string; market: Market }; onReset: () => void }) {
  const [state, action] = useActionState(stamped(checkAirlineBooking), {} as BookingCheckState & { receivedAt?: number });
  const c = state.check;
  const { expiresAt, expired, expire } = useQuoteExpiry(c, state.receivedAt);
  const started = Boolean(state.returns || c);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {(!state.returns || expired) && (!c || expired) && (
          <form action={action}>
            <input type="hidden" name="token" value={token} />
            {/* Round trip: re-check the same picked return (one fresh supplier request). */}
            {state.picked && <input type="hidden" name="ret" value={state.picked} />}
            <Submit variant="secondary" pendingLabel="Checking with Google Flights… (~10s)">{expired ? "Refresh airline prices" : "Check airline booking"}</Submit>
          </form>
        )}
        {started && (
          <button type="button" onClick={onReset} className={btn.ghost}>
            Start over
          </button>
        )}
      </div>
      {state.error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{state.error}</p>}
      {state.returns && <ReturnPicker state={state} token={token} action={action} currency={currency} searchedPrice={searchedPrice} />}
      {c && (
        <BookingCheckView c={c} expired={expired} expiresAt={expiresAt} onExpired={expire}
          extra={twin && <MarketCompare picked={state.picked} key={c.checkedAt} token={token} twin={twin} primary={c} primaryMarket={c.market} />} />
      )}
    </div>
  );
}

/** A fresh airline booking check: verification checklist, exact flights, and airline-direct fares. Presentational. */
export function BookingCheckView({ c, expired, expiresAt, onExpired, extra }: { c: BookingCheck; expired: boolean; expiresAt?: string; onExpired: () => void; extra?: ReactNode }) {
  const expire = onExpired;
  const { online: airline, offline, agencies: others, lowestComparable, coverage } = groupBookingOptions(c.options);
  const lowestFare = airline[0];
  return (
      <div className="grid gap-3 rounded-2xl border border-accent/25 bg-canvas/70 p-3 text-sm sm:p-4" data-testid="booking-check">
        <div className="flex items-center gap-3">
          <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full ${expired || !lowestFare ? "bg-amber-500/15 text-amber-300" : "bg-success/15 text-emerald-300"}`}>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Zm-3-10 2 2 4-4" /></svg>
          </span>
          <div>
            <h3 className="font-display text-lg font-bold italic leading-tight">{expired ? "Quote expired" : lowestFare ? "Deal checked" : "Checked: no airline fare returned"}</h3>
            <p className="text-xs text-muted">{expired ? "Refresh to check these exact flights again" : "Airline prices just re-checked for these exact flights"}</p>
          </div>
        </div>
        <ul className="grid gap-1.5 sm:grid-cols-2" aria-label="What was checked">
          <Check ok={!expired}>{expired ? "Price check expired: refresh" : `Price re-checked ${timeAgo(c.checkedAt)}`}</Check>
          <Check ok={Boolean(lowestFare)}>{lowestFare ? `Total for ${c.adults} traveller${c.adults > 1 ? "s" : ""} incl. taxes: from ${formatMoney(lowestFare.price, c.currency)}, before bags` : "No online airline fare returned"}</Check>
          <Check ok={airline.length > 0}>{airline.length ? `Sold by the airline (${[...new Set(airline.map((o) => o.seller))].join(", ")})` : "No airline-direct checkout"}</Check>
          <Check ok={coverage.baggageComparable}>{coverage.baggageComparable ? "Same baggage policy on every online fare" : coverage.onlineFares > 0 && coverage.baggageConfirmed === coverage.onlineFares ? "Baggage differs between fares: compare below" : "Baggage not confirmed for every online fare"}</Check>
        </ul>
        <p role="status" className="text-xs text-muted">
          Checked {timeAgo(c.checkedAt)} with Google Flights data via SerpApi · {c.adults} adult{c.adults > 1 ? "s" : ""} · market {c.market.toUpperCase()} · {c.currency}
          {lowestFare ? ` · ${airline.length} online airline fare${airline.length > 1 ? "s" : ""} from ${formatMoney(lowestFare.price, c.currency)}` : " · no online airline fare returned"}
        </p>
        <p className="text-xs text-muted">
          Market is the supplier&apos;s country setting, not a claim that you are located there or eligible for every local payment rule.
        </p>
        {expired && (
          <Notice tone="warning">
            This airline quote expired. Refresh it before opening checkout so the flights and price are checked again.
          </Notice>
        )}
        {airline.length > 0 && (
          <Notice tone={coverage.baggageComparable ? "info" : "warning"}>
            {coverage.baggageComparable && lowestComparable
              ? `Lowest comparable airline fare: ${formatMoney(lowestComparable.price, c.currency)} among ${coverage.onlineFares} checked online fare${coverage.onlineFares > 1 ? "s" : ""}; all report the same baggage policy.`
              : `No cheapest all-in airline is labeled. Totals exclude bag fees: baggage is reported for ${coverage.baggageConfirmed} of ${coverage.onlineFares} online fares and the policies differ or are incomplete.`}
            {" "}Coverage: {coverage.airlineSellers} airline seller{coverage.airlineSellers !== 1 ? "s" : ""}; fare rules reported for {coverage.termsConfirmed} of {coverage.onlineFares}. Agencies are excluded.
          </Notice>
        )}
        <ol className="grid gap-0 rounded-xl border border-line bg-surface p-3" aria-label="Flights in this booking">
          {c.segments.map((s, i) => (
            <li key={s.flight + s.depart} className="relative grid grid-cols-[auto_1fr] gap-x-3 pb-3 last:pb-0">
              <span aria-hidden className="relative flex flex-col items-center">
                <span className="mt-1 size-2.5 rounded-full border-2 border-accent bg-surface" />
                {i < c.segments.length - 1 && <span className="w-px flex-1 bg-line" />}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{s.from} {s.depart.slice(11) || s.depart} → {s.to} {s.arrive.slice(-5)}</span>
                <span className="block text-xs text-muted">{s.depart.slice(0, 10)} · {s.flight} · {s.airline}</span>
              </span>
            </li>
          ))}
        </ol>
        {lowestFare && lowestFare.price !== c.searchedPrice && (
          <Notice tone="warning">
            Search showed {formatMoney(c.searchedPrice, c.currency)}. The lowest online airline total returned is {formatMoney(lowestFare.price, c.currency)} before optional extras.
          </Notice>
        )}
        {airline.length ? (
          <div className="grid gap-2">
            <p className="font-semibold">Book directly with the airline</p>
            {airline.slice(0, 3).map((o, i) => (
              <FareOption key={i} o={o} currency={c.currency} adults={c.adults} handoffActive={!expired} expiresAt={expiresAt} onExpired={expire} lowestComparable={o === lowestComparable} check={c} />
            ))}
            {airline.length > 3 && (
              <details>
                <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-accent-strong">
                  Show {airline.length - 3} more fare type{airline.length - 3 > 1 ? "s" : ""}
                </summary>
                <div className="mt-2 grid gap-2">
                  {airline.slice(3).map((o, i) => (
                    <FareOption key={i} o={o} currency={c.currency} adults={c.adults} handoffActive={!expired} expiresAt={expiresAt} onExpired={expire} lowestComparable={o === lowestComparable} check={c} />
                  ))}
                </div>
              </details>
            )}
            <p className="text-xs text-muted">
              Takes you to the airline&apos;s cart with these flights through Google&apos;s booking link. Google shows whole-unit prices, so the airline&apos;s total can differ by cents. Check the total there before paying.
            </p>
          </div>
        ) : (
          <p>This check returned no online airline checkout for the selected flights.</p>
        )}
        {offline.length > 0 && (
          <details>
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">
              Airline quotes without online checkout ({offline.length})
            </summary>
            {offline.map((o, i) => <FareOption key={i} o={o} currency={c.currency} adults={c.adults} handoffActive={!expired} expiresAt={expiresAt} onExpired={expire} lowestComparable={o === lowestComparable} check={c} />)}
          </details>
        )}
        {others.length > 0 && (
          <details>
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">
              Other sellers ({others.length}, not the airline, no booking link)
            </summary>
            <ul className="text-muted">
              {others.map((o, i) => (
                <li key={i}>
                  {o.seller}: {formatMoney(o.price, c.currency)}
                </li>
              ))}
            </ul>
          </details>
        )}
        {!expired && extra}
        {c.notes.map((n) => (
          <p key={n} className="text-xs text-muted">{n}</p>
        ))}
      </div>

  );
}

/** On-demand fresh booking check for a Google Flights (SerpApi) result, with airline-direct handoffs. */
export function AirlineCheck({ token, currency, searchedPrice, twin }: { token: string; currency: string; searchedPrice: number; twin?: { token: string; market: Market } }) {
  // Remounting the panel is the reset: it clears the action state without another request.
  const [run, setRun] = useState(0);
  return <CheckPanel key={run} token={token} currency={currency} searchedPrice={searchedPrice} twin={twin} onReset={() => setRun((n) => n + 1)} />;
}

