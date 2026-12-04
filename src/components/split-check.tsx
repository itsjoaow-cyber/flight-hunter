"use client";

import Link from "next/link";
import { useActionState } from "react";
import { checkSplitTickets, type SplitCheckState } from "@/app/actions";
import type { SplitLeg } from "@/lib/deals/split-tickets";
import { formatDate, formatMoney } from "@/lib/format";
import { Submit } from "./action-form";
import { Notice } from "./ui";

function Leg({ title, leg, currency, href }: { title: string; leg: SplitLeg; currency: string; href: string }) {
  return (
    <li className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface p-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
        <p className="font-semibold">{leg.origin} → {leg.destination} · {formatDate(leg.departDate)}{leg.departTime ? ` ${leg.departTime}` : ""}</p>
        <p className="truncate text-xs text-muted">{[leg.stops === 0 ? "Nonstop" : `${leg.stops} stop${leg.stops > 1 ? "s" : ""}`, leg.carrier, leg.flights.join(" · ")].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-display text-lg font-bold">{formatMoney(leg.price, currency)}</p>
        <Link prefetch={false} href={href} className="text-xs font-semibold text-accent-strong hover:underline">Check this ticket</Link>
      </div>
    </li>
  );
}

/** On-demand comparison of a round trip with two separate one-way tickets, with the risks spelled out. */
export function SplitCheck({ token }: { token: string }) {
  const [state, action] = useActionState(checkSplitTickets, {} as SplitCheckState);
  const r = state.result;
  return (
    <div className="grid gap-2 text-sm" data-testid="split-check">
      {!r && (
        <form action={action} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="token" value={token} />
          <Submit variant="secondary" pendingLabel="Pricing one-way tickets… (~10s)">Compare two one-way tickets</Submit>
          <span className="text-xs text-muted">Uses up to 2 searches</span>
        </form>
      )}
      {state.error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{state.error}</p>}
      {r && (
        <div role="status" tabIndex={-1} ref={(el) => el?.focus()} className="grid gap-2 rounded-2xl border border-line bg-canvas/60 p-3 outline-none">
          <p className="font-semibold">Two one-way tickets vs this round trip</p>
          {r.why ? (
            <p className="text-muted">{r.why}, so there is nothing to compare.</p>
          ) : (
            <>
              <ul className="grid gap-2">
                <Leg title="Outbound ticket" leg={r.out!} currency={r.currency} href={state.links![0]} />
                <Leg title="Return ticket" leg={r.back!} currency={r.currency} href={state.links![1]} />
              </ul>
              <p>
                Two one-ways: <strong>{formatMoney(r.total!, r.currency)}</strong> vs round trip from <strong>{formatMoney(r.roundTrip, r.currency)}</strong>{" "}
                {r.difference! > 0 ? (
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">({formatMoney(r.difference!, r.currency)} less as separate tickets)</span>
                ) : r.difference! < 0 ? (
                  <span className="text-muted">(round trip is {formatMoney(-r.difference!, r.currency)} cheaper)</span>
                ) : (
                  <span className="text-muted">(same price)</span>
                )}
              </p>
              {r.difference! > 0 && (
                <Notice tone="warning">
                  Separate tickets are two bookings{r.mixedAirlines ? " on different airlines" : ""}: if one flight is delayed or cancelled the other airline owes you nothing, and changes, refunds, fees, and baggage are handled per ticket. Check each ticket&apos;s price before booking.
                </Notice>
              )}
              <p className="text-xs text-muted">
                {r.out!.flights.length && !r.sameOutbound ? "The outbound ticket is a different flight from this card's (its own flights weren't offered one-way). " : ""}
                {r.priceCoverage === "all_in"
                  ? "Comparable all-in party totals including known mandatory charges and the requested baggage"
                  : "Comparable party fare totals; bags and extras may cost more"} for the same airports, dates, cabin, price evidence, and connection-risk scope, with no more stops than this trip. Current Google Flights search quotes, not yet re-checked with the airlines.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
