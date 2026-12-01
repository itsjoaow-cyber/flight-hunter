"use client";

import { useActionState } from "react";
import { checkAirlineBooking, type BookingCheckState } from "@/app/actions";
import { formatMoney, perTravellerAverage, timeAgo } from "@/lib/format";
import { Submit } from "./action-form";
import { btn } from "./ui";

// Must match GOOGLE_BOOKING_URL in lib/providers/serpapi.ts (server-only module, so not imported here).
const GOOGLE_BOOKING_URL = "https://www.google.com/travel/clk/f";

/** On-demand fresh booking check for a Google Flights (SerpApi) result, with airline-direct handoffs. */
export function AirlineCheck({ token }: { token: string }) {
  const [state, action] = useActionState(checkAirlineBooking, {} as BookingCheckState);
  const c = state.check;
  const airline = c?.options.filter((o) => o.airline) ?? [];
  const others = c?.options.filter((o) => !o.airline) ?? [];
  const cheapest = airline[0];
  return (
    <div className="grid gap-2">
      <form action={action}>
        <input type="hidden" name="token" value={token} />
        <Submit variant="secondary">{c ? "Check again" : "Check airline booking"}</Submit>
      </form>
      {state.error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{state.error}</p>}
      {c && (
        <div role="status" className="grid gap-3 rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-800" data-testid="booking-check">
          <p className="text-xs text-zinc-500">
            Checked {timeAgo(c.checkedAt)} with Google Flights data via SerpApi · {c.adults} adult{c.adults > 1 ? "s" : ""} · {c.currency}
          </p>
          <ul className="grid gap-0.5">
            {c.segments.map((s) => (
              <li key={s.flight + s.depart}>
                <span className="font-medium">{s.flight}</span> {s.from} {s.depart} → {s.to} {s.arrive} <span className="text-zinc-500">({s.airline})</span>
              </li>
            ))}
          </ul>
          {cheapest && cheapest.price !== c.searchedPrice && (
            <p className="text-amber-700 dark:text-amber-400">
              Price changed: the search showed {formatMoney(c.searchedPrice, c.currency)}; the lowest airline fare now is {formatMoney(cheapest.price, c.currency)}.
            </p>
          )}
          {airline.length ? (
            <div className="grid gap-2">
              <p className="font-semibold">Book directly with the airline</p>
              {airline.map((o, i) => {
                const avg = perTravellerAverage(o.price, c.adults);
                return (
                  <div key={i} className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-zinc-50 p-2 dark:bg-zinc-800/50">
                    <div className="min-w-[14rem] flex-1">
                      <p className="font-medium">
                        {o.seller}
                        {o.fareBrand && ` · ${o.fareBrand}`}
                      </p>
                      <p className="text-xs text-zinc-500">{[...o.baggage, ...o.terms].join(" · ")}</p>
                    </div>
                    <div className="ml-auto text-right">
                      <p className="font-semibold">{formatMoney(o.price, c.currency)}</p>
                      {avg != null && <p className="text-xs text-zinc-500">≈ {formatMoney(avg, c.currency)} avg per traveller</p>}
                      {o.handoffToken ? (
                        <form method="post" action={GOOGLE_BOOKING_URL} target="_blank" rel="noopener noreferrer" className="mt-1">
                          <input type="hidden" name="u" value={o.handoffToken} />
                          <button type="submit" className={btn.primary}>Continue to {o.seller}</button>
                        </form>
                      ) : (
                        o.phone && <p className="text-xs text-zinc-500">Phone booking only: {o.phone}</p>
                      )}
                    </div>
                  </div>
                );
              })}
              <p className="text-xs text-zinc-500">
                Opens the airline&apos;s cart in a new tab with these flights through Google&apos;s booking link. Google shows whole-unit prices, so the airline&apos;s total can differ by cents. Check the total there before paying.
              </p>
            </div>
          ) : (
            <p>No airline sells this exact itinerary directly right now.</p>
          )}
          {others.length > 0 && (
            <div>
              <p className="font-semibold">Other sellers (not the airline, no booking link)</p>
              <ul className="text-zinc-600 dark:text-zinc-400">
                {others.map((o, i) => (
                  <li key={i}>
                    {o.seller}: {formatMoney(o.price, c.currency)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {c.notes.map((n) => (
            <p key={n} className="text-xs text-zinc-500">{n}</p>
          ))}
        </div>
      )}
    </div>
  );
}
