"use client";

import { useActionState, useEffect, useState } from "react";
import { checkAirlineBooking, type BookingCheckState } from "@/app/actions";
import type { BookingOption } from "@/lib/providers/serpapi";
import { groupBookingOptions } from "@/lib/deals/booking-options";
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

function FareOption({ o, currency, adults, handoffActive, expiresAt, onExpired, lowestComparable = false }: { o: BookingOption; currency: string; adults: number; handoffActive: boolean; expiresAt?: string; onExpired: () => void; lowestComparable?: boolean }) {
  const avg = perTravellerAverage(o.price, adults);
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-surface p-3">
      <div className="min-w-[14rem] flex-1">
        <p className="font-semibold">
          {o.seller}
          {o.fareBrand && <span className="font-normal text-muted"> · {o.fareBrand}</span>}
        </p>
        <p className="mt-0.5 text-xs text-muted">{[...(o.baggage.length ? o.baggage : ["Baggage allowance unconfirmed"]), ...(o.terms.length ? o.terms : ["Fare rules unconfirmed"])].join(" · ")}</p>
      </div>
      <div className="ml-auto text-right">
        <p className="text-lg font-bold tracking-tight">{formatMoney(o.price, currency)}</p>
        <p className="text-xs text-muted">party total incl. taxes, before bags</p>
        {lowestComparable && <p className="text-xs font-semibold text-accent-strong">Lowest with the same reported baggage policy</p>}
        {avg != null && <p className="text-xs text-muted">{formatMoney(avg, currency)} avg per traveller</p>}
        {o.handoffToken && handoffActive ? (
          <form
            method="post"
            action={GOOGLE_BOOKING_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2"
            onSubmit={(event) => {
              if (!expiresAt || Date.now() < Date.parse(expiresAt)) return;
              event.preventDefault();
              onExpired();
            }}
          >
            <input type="hidden" name="u" value={o.handoffToken} />
            <button type="submit" className={btn.primary}>
              Continue to {o.seller}
              <span aria-hidden>↗</span>
              <span className="sr-only"> (opens in a new tab)</span>
            </button>
          </form>
        ) : (
          <p className="text-xs text-muted">
            {o.handoffToken ? "Quote expired — refresh before opening airline checkout" : o.phone ? `Phone booking: ${o.phone}` : "Online checkout link unavailable"}
          </p>
        )}
      </div>
    </div>
  );
}

function CheckPanel({ token, currency, searchedPrice, onReset }: { token: string; currency: string; searchedPrice: number; onReset: () => void }) {
  // Stamp receipt on this device's clock so a skewed PC clock can't extend or kill the quote's lifetime.
  const [state, action] = useActionState(
    async (prev: BookingCheckState & { receivedAt?: number }, form: FormData) => ({ ...(await checkAirlineBooking(prev, form)), receivedAt: Date.now() }),
    {} as BookingCheckState & { receivedAt?: number },
  );
  const c = state.check;
  const expiresAt = c && state.receivedAt ? new Date(state.receivedAt + Date.parse(c.expiresAt) - Date.parse(c.checkedAt)).toISOString() : undefined;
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
  const expired = Boolean(expiresAt && expiredAt === expiresAt);
  const { online: airline, offline, agencies: others, lowestComparable, coverage } = groupBookingOptions(c?.options ?? []);
  const lowestFare = airline[0];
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
        <div className="grid gap-3 rounded-xl border border-line bg-canvas/60 p-3 text-sm" data-testid="booking-check">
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
          <ul className="grid gap-0.5">
            {c.segments.map((s) => (
              <li key={s.flight + s.depart}>
                <span className="font-semibold">{s.flight}</span> {s.from} {s.depart} → {s.to} {s.arrive} <span className="text-muted">({s.airline})</span>
              </li>
            ))}
          </ul>
          {lowestFare && lowestFare.price !== c.searchedPrice && (
            <Notice tone="warning">
              Search showed {formatMoney(c.searchedPrice, c.currency)}. The lowest online airline total returned is {formatMoney(lowestFare.price, c.currency)} before optional extras.
            </Notice>
          )}
          {airline.length ? (
            <div className="grid gap-2">
              <p className="font-semibold">Book directly with the airline</p>
              {airline.slice(0, 3).map((o, i) => (
                <FareOption key={i} o={o} currency={c.currency} adults={c.adults} handoffActive={!expired} expiresAt={expiresAt} onExpired={() => expiresAt && setExpiredAt(expiresAt)} lowestComparable={o === lowestComparable} />
              ))}
              {airline.length > 3 && (
                <details>
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-accent-strong">
                    Show {airline.length - 3} more fare type{airline.length - 3 > 1 ? "s" : ""}
                  </summary>
                  <div className="mt-2 grid gap-2">
                    {airline.slice(3).map((o, i) => (
                      <FareOption key={i} o={o} currency={c.currency} adults={c.adults} handoffActive={!expired} expiresAt={expiresAt} onExpired={() => expiresAt && setExpiredAt(expiresAt)} lowestComparable={o === lowestComparable} />
                    ))}
                  </div>
                </details>
              )}
              <p className="text-xs text-muted">
                Opens the airline&apos;s cart in a new tab with these flights through Google&apos;s booking link. Google shows whole-unit prices, so the airline&apos;s total can differ by cents. Check the total there before paying.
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
              {offline.map((o, i) => <FareOption key={i} o={o} currency={c.currency} adults={c.adults} handoffActive={!expired} expiresAt={expiresAt} onExpired={() => expiresAt && setExpiredAt(expiresAt)} lowestComparable={o === lowestComparable} />)}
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
          {c.notes.map((n) => (
            <p key={n} className="text-xs text-muted">{n}</p>
          ))}
        </div>
      )}
    </div>
  );
}

/** On-demand fresh booking check for a Google Flights (SerpApi) result, with airline-direct handoffs. */
export function AirlineCheck({ token, currency, searchedPrice }: { token: string; currency: string; searchedPrice: number }) {
  // Remounting the panel is the reset: it clears the action state without another request.
  const [run, setRun] = useState(0);
  return <CheckPanel key={run} token={token} currency={currency} searchedPrice={searchedPrice} onReset={() => setRun((n) => n + 1)} />;
}

