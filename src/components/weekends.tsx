"use client";

import { useState } from "react";
import { AirportPicker, resolvePlace, useAirportIndex } from "./airport-picker";
import { Icon } from "./icons";
import { btn, fieldLabel, input } from "./ui";

/** Origin and travellers only: the planner itself needs nothing else, and each hunt is an ordinary search. */
export function WeekendForm({ initial }: { initial: { origin?: string; adults?: string; currency?: string; market?: string; originError?: string } }) {
  const { idx, failed } = useAirportIndex();
  const [origin, setOrigin] = useState((initial.origin ?? "").toUpperCase());
  const [error, setError] = useState(initial.originError);
  return (
    <form
      action="/weekends"
      method="get"
      className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end"
      onSubmit={(e) => {
        if (!origin) {
          e.preventDefault();
          setError("Choose where you're flying from");
        }
      }}
    >
      <input type="hidden" name="origin" value={origin} />
      {initial.currency && <input type="hidden" name="currency" value={initial.currency} />}
      {initial.market && <input type="hidden" name="market" value={initial.market} />}
      <div className="min-w-0">
        <label htmlFor="w-origin" className={fieldLabel}>From</label>
        <AirportPicker
          key={origin}
          id="w-origin"
          label="From"
          place={origin ? resolvePlace(idx, origin) : null}
          onChange={(p) => {
            setOrigin(p.code);
            setError(undefined);
          }}
          idx={idx}
          failed={failed}
          error={error}
          placeholder="Your home airport or city"
        />
        {error && <p id="w-origin-error" className="mt-1 text-sm text-red-700 dark:text-red-400">{error}</p>}
      </div>
      <div>
        <label htmlFor="w-adults" className={fieldLabel}>Travellers</label>
        <input id="w-adults" name="adults" type="number" min={1} max={9} inputMode="numeric" defaultValue={initial.adults ?? "1"} className={`${input} min-h-14`} />
      </div>
      <button type="submit" className={`${btn.primary} min-h-14 text-base sm:px-6`}>
        <Icon name="calendar" className="size-5" /> Plan my weekends
      </button>
    </form>
  );
}
