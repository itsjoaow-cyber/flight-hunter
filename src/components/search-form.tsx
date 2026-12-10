"use client";

import { useState, type ReactNode } from "react";
import { MAX_DESTINATIONS, parseSearch, type SearchErrors } from "@/lib/search/schema";
import { CABINS, CURRENCIES, CURRENCY_LABELS, MARKET_CODES, MARKET_LABELS } from "@/lib/types";
import { AirportPicker, resolvePlace, useAirportIndex } from "./airport-picker";
import { Icon } from "./icons";
import { btn, fieldLabel, input } from "./ui";

import { TripCalendar } from "./trip-calendar";

function Field({ label, name, error, children, className = "" }: { label: string; name: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={name} className={fieldLabel}>
        {label}
      </label>
      {children}
      {error && (
        <p id={`${name}-error`} className="mt-1 text-xs text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

const chip = "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-medium text-muted transition-colors hover:border-accent hover:text-ink";

function Segmented<T extends string>({ legend, name, value, onChange, options }: {
  legend: string; name: string; value: T; onChange: (v: T) => void; options: [T, string][];
}) {
  return (
    <fieldset className="inline-flex rounded-full border border-line bg-soft/60 p-1">
      <legend className="sr-only">{legend}</legend>
      {options.map(([v, label]) => (
        <label key={v} className={`inline-flex min-h-9 cursor-pointer items-center rounded-full px-3.5 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${value === v ? "bg-accent text-on-accent shadow-sm" : "text-muted hover:text-ink"}`}>
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

const codesFrom = (s?: string) =>
  (s ?? "")
    .toUpperCase()
    .split(/[\s,]+/)
    .filter((c) => /^[A-Z]{3}$/.test(c) && c !== "ANY");

export function SearchForm({ initial = {}, serverErrors = {}, source }: {
  initial?: Record<string, string>; serverErrors?: SearchErrors; source?: string;
}) {
  const [errors, setErrors] = useState<SearchErrors>(serverErrors);
  const [anywhere, setAnywhere] = useState((initial.to ?? "").toUpperCase() === "ANY");
  const [mode, setMode] = useState<"exact" | "flexible">(initial.dateMode === "flexible" ? "flexible" : "exact");
  const [flex, setFlex] = useState(initial.flex ?? "");
  const [oneWay, setOneWay] = useState(initial.oneWay === "1");
  const [origin, setOrigin] = useState(codesFrom(initial.origin)[0] ?? "");
  const [dests, setDests] = useState(codesFrom(initial.to).slice(0, MAX_DESTINATIONS));
  const [justAdded, setJustAdded] = useState(false);
  const { idx, failed } = useAirportIndex();
  const err = (k: string) => errors[k];
  const canSwap = Boolean(origin && dests.length === 1 && !anywhere);
  // Advanced fields start folded unless the search already uses them or one has an error.
  const advancedOpen = Boolean(initial.maxPrice || initial.compare || (initial.market && initial.market !== "us") || (initial.currency && initial.currency !== "USD") || err("maxPrice") || err("market") || err("compare"));
  const aria = (k: string) => (errors[k] ? { "aria-invalid": true as const, "aria-describedby": `${k}-error` } : {});

  return (
    <form
      action="/search"
      method="get"
      noValidate
      className="@container grid gap-4"
      onSubmit={(e) => {
        const data = Object.fromEntries(new FormData(e.currentTarget));
        const r = parseSearch(data, new Date(), idx ?? undefined);
        if (!r.ok) {
          e.preventDefault();
          setErrors({ ...r.errors, ...(!origin ? { origin: "Choose where you're flying from" } : {}) });
        }
      }}
    >
      {source && <input type="hidden" name="source" value={source} />}
      <input type="hidden" name="origin" value={origin} />
      <input type="hidden" name="to" value={anywhere ? "ANY" : dests.join(",")} />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented legend="Trip type" name="tripType" value={oneWay ? "oneway" : "round"} onChange={(v) => setOneWay(v === "oneway")} options={[["round", "Round trip"], ["oneway", "One way"]]} />
        {oneWay && <input type="hidden" name="oneWay" value="1" />}
        <Segmented legend="Date type" name="dateMode" value={mode} onChange={setMode} options={[["exact", "Exact dates"], ["flexible", "Flexible window"]]} />
        {mode === "exact" && !anywhere && (
          <label className={`${chip} cursor-pointer`}>
            <span className="sr-only">Date flexibility</span>
            {/* Unnamed when off, so exact searches don't carry an empty ?flex= */}
            <select name={flex ? "flex" : undefined} value={flex} onChange={(e) => setFlex(e.target.value)} className="-my-px min-h-11 cursor-pointer bg-transparent outline-none">
              <option value="">Exact dates only</option>
              <option value="1">± 1 day</option>
              <option value="2">± 2 days</option>
              <option value="3">± 3 days</option>
            </select>
          </label>
        )}
        <button type="button" aria-pressed={anywhere} onClick={() => setAnywhere((v) => !v)} className={`${chip} ${anywhere ? "border-accent bg-accent-soft text-accent-strong" : ""}`}>
          <Icon name="globe" className="size-4" /> {anywhere ? "✓ Anywhere" : "Anywhere"}
        </button>
        <label className={`${chip} cursor-pointer has-[:checked]:border-accent has-[:checked]:text-accent-strong`}>
          <input type="checkbox" name="direct" value="1" defaultChecked={initial.direct === "1"} className="size-4 accent-accent" />
          Direct only
        </label>
      </div>

      {/* One row on desktop (From · To · Dates · Travellers · Cabin · Search), stacked on phones. */}
      <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)_5rem_8rem_auto] @4xl:items-start @4xl:[&_input]:min-h-14">
        <div className="relative col-span-2 @4xl:col-span-1">
          <Field label="From" name="origin" error={err("origin")}>
            <AirportPicker
              key={origin}
              id="origin"
              label="From"
              place={origin ? resolvePlace(idx, origin) : null}
              onChange={(p) => {
                setOrigin(p.code);
                setErrors((x) => ({ ...x, origin: undefined, to: undefined }));
              }}
              idx={idx}
              failed={failed}
              error={err("origin")}
              placeholder="Leaving from: city or airport"
            />
          </Field>
          {canSwap && (
            <button
              type="button"
              onClick={() => { setOrigin(dests[0]); setDests([origin]); }}
              aria-label="Swap origin and destination"
              title="Swap origin and destination"
              className="absolute -bottom-[1.6rem] right-4 z-10 grid size-11 place-items-center rounded-full border border-line bg-soft text-accent shadow-md transition-colors hover:border-accent @4xl:-right-[1.75rem] @4xl:bottom-auto @4xl:top-[1.85rem]"
            >
              <Icon name="swap" className="size-5" />
            </button>
          )}
        </div>
        <div className="col-span-2 @4xl:col-span-1">
          <Field label={dests.length > 1 ? `To (${dests.length} destinations)` : "To"} name={anywhere ? "to-any" : dests.length ? "to-0" : "to-add"} error={err("to")}>
            <div className="grid gap-2">
              {anywhere ? (
                <div id="to-any" className={`${input} flex min-h-14 items-center text-muted`}>
                  Anywhere: cheapest places
                </div>
              ) : (
                <>
                  {dests.map((code, i) => (
                    <AirportPicker
                      key={`${i}-${code}`}
                      id={`to-${i}`}
                      label={`Destination ${i + 1}`}
                      place={resolvePlace(idx, code)}
                      onChange={(p) => {
                        setDests((d) => d.map((c, j) => (j === i ? p.code : c)));
                        setErrors((x) => ({ ...x, to: undefined }));
                      }}
                      onRemove={() => setDests((d) => d.filter((_, j) => j !== i))}
                      idx={idx}
                      failed={failed}
                      exclude={dests.filter((_, j) => j !== i)}
                      error={err("to")}
                    />
                  ))}
                  {dests.length < MAX_DESTINATIONS && (
                    <AirportPicker
                      key={`add-${dests.length}`}
                      id="to-add"
                      label={dests.length ? "Add another destination" : "To"}
                      place={null}
                      onChange={(p) => {
                        setDests((d) => [...d, p.code]);
                        setJustAdded(true);
                        setErrors((x) => ({ ...x, to: undefined }));
                      }}
                      addMode
                      startEditing={justAdded}
                      idx={idx}
                      failed={failed}
                      exclude={dests}
                      error={dests.length ? undefined : err("to")}
                      placeholder={dests.length ? "+ Add destination" : "Going to: city or airport"}
                    />
                  )}
                </>
              )}
            </div>
          </Field>
        </div>
        <div className="col-span-2 @4xl:col-span-1">
          <span className={fieldLabel} aria-hidden>{mode === "flexible" ? "Date window" : "Dates"}</span>
          <TripCalendar key={mode} initial={initial} flexible={mode === "flexible"} oneWay={oneWay} errors={errors} />
        </div>
        <Field label="Travellers" name="adults" error={err("adults")}>
          <input id="adults" type="number" inputMode="numeric" min={1} max={9} name="adults" defaultValue={initial.adults ?? "1"} className={`${input} @4xl:min-h-14`} {...aria("adults")} />
        </Field>
        <Field label="Cabin" name="cabin">
          <select id="cabin" name="cabin" defaultValue={initial.cabin ?? "economy"} className={`${input} @4xl:min-h-14`}>
            {CABINS.map((c) => (
              <option key={c} value={c}>
                {c.replace("_", " ").replace(/^\w/, (x) => x.toUpperCase())}
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" className={`${btn.primary} col-span-2 min-h-14 text-base max-md:bg-ink max-md:text-canvas max-md:shadow-none @4xl:col-span-1 @4xl:mt-5 @4xl:px-6`}>
          <Icon name="search" className="size-5" /> Search flights
        </button>
      </div>

      {mode === "flexible" && !oneWay && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          <Field label="Min nights" name="tripMin" error={err("tripMin")}>
            <input id="tripMin" type="number" inputMode="numeric" min={1} max={30} name="tripMin" defaultValue={initial.tripMin ?? "3"} className={input} {...aria("tripMin")} />
          </Field>
          <Field label="Max nights" name="tripMax" error={err("tripMax")}>
            <input id="tripMax" type="number" inputMode="numeric" min={1} max={30} name="tripMax" defaultValue={initial.tripMax ?? "7"} className={input} {...aria("tripMax")} />
          </Field>
        </div>
      )}

      <details open={advancedOpen} className="group rounded-2xl border border-line bg-soft/40 px-3 [&[open]]:pb-3">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between text-sm font-semibold">
          More options: budget, market, currency
          <span aria-hidden className="text-muted transition-transform group-open:rotate-180">▾</span>
        </summary>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Budget (total)" name="maxPrice" error={err("maxPrice")}>
          <input id="maxPrice" type="number" inputMode="decimal" min={1} name="maxPrice" defaultValue={initial.maxPrice ?? ""} placeholder="Any" className={input} {...aria("maxPrice")} />
        </Field>
        <Field label="Market" name="market" error={err("market")}>
          <select id="market" name="market" defaultValue={initial.market ?? "us"} className={input} {...aria("market")}>
            {MARKET_CODES.map((market) => (
              <option key={market} value={market}>{MARKET_LABELS[market]}</option>
            ))}
          </select>
        </Field>
        <Field label="Compare with" name="compare" error={err("compare")}>
          <select id="compare" name="compare" defaultValue={initial.compare ?? ""} className={input} {...aria("compare")}>
            <option value="">No second market</option>
            {MARKET_CODES.map((market) => (
              <option key={market} value={market}>{MARKET_LABELS[market]}</option>
            ))}
          </select>
        </Field>
        <Field label="Currency" name="currency">
          <select id="currency" name="currency" defaultValue={initial.currency ?? "USD"} className={input}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>{c} — {CURRENCY_LABELS[c]}</option>
            ))}
          </select>
        </Field>
      </div>
      <p className="mt-3 text-xs text-muted">
        Market changes the country point of sale for sources that support it; currency only changes the returned-price currency. Compare with prices the same trip in a second market in the same currency (exact dates, one destination). Airline residency and payment rules can still apply.
      </p>
      </details>
    </form>
  );
}
