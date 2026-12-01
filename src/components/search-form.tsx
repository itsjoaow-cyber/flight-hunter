"use client";

import { useState, type ReactNode } from "react";
import { MAX_DESTINATIONS, parseSearch, type SearchErrors } from "@/lib/search/schema";
import { CABINS, CURRENCIES } from "@/lib/types";
import { AirportPicker, resolvePlace, useAirportIndex } from "./airport-picker";
import { btn, input } from "./ui";

import { TripCalendar } from "./trip-calendar";

function Field({ label, name, error, children, className = "" }: { label: string; name: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={name} className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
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
  const [mode, setMode] = useState(initial.dateMode === "flexible" ? "flexible" : "exact");
  const [oneWay, setOneWay] = useState(initial.oneWay === "1");
  const [origin, setOrigin] = useState(codesFrom(initial.origin)[0] ?? "");
  const [dests, setDests] = useState(codesFrom(initial.to).slice(0, MAX_DESTINATIONS));
  const [justAdded, setJustAdded] = useState(false);
  const { idx, failed } = useAirportIndex();
  const err = (k: string) => errors[k];
  const aria = (k: string) => (errors[k] ? { "aria-invalid": true as const, "aria-describedby": `${k}-error` } : {});

  return (
    <form
      action="/search"
      method="get"
      noValidate
      className="grid gap-4"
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
      <div className="grid gap-3 md:grid-cols-[1fr_1.3fr]">
        <Field label="From" name="origin" error={err("origin")}>
          <AirportPicker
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
        <Field label={dests.length > 1 ? `To (${dests.length} destinations)` : "To"} name={anywhere ? "to-any" : dests.length ? "to-0" : "to-add"} error={err("to")}>
          <div className="grid gap-2">
            {anywhere ? (
              <div id="to-any" className={`${input} flex min-h-14 items-center text-zinc-600 dark:text-zinc-400`}>
                Anywhere: show me the cheapest places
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
                    placeholder={dests.length ? "+ Add another destination (optional)" : "Going to: city or airport"}
                  />
                )}
              </>
            )}
            <button type="button" aria-pressed={anywhere} onClick={() => setAnywhere((v) => !v)} className={`${anywhere ? btn.primary : btn.secondary} justify-self-start`}>
              {anywhere ? "✓ Anywhere" : "Anywhere"}
            </button>
          </div>
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Date type" className="inline-flex rounded-full border border-zinc-300 p-1 dark:border-zinc-700">
          {(["exact", "flexible"] as const).map((m) => (
            <label key={m} className={`cursor-pointer rounded-full px-3 py-1.5 text-sm ${mode === m ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : ""}`}>
              <input type="radio" name="dateMode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
              {m === "exact" ? "Exact dates" : "Flexible window"}
            </label>
          ))}
        </div>
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 px-2 text-sm">
          <input type="checkbox" name="oneWay" value="1" checked={oneWay} onChange={(e) => setOneWay(e.target.checked)} className="size-4 accent-accent" />
          One-way
        </label>
      </div>

      <TripCalendar key={mode} initial={initial} flexible={mode === "flexible"} oneWay={oneWay} errors={errors} />
      {mode === "flexible" && (
        <div className="grid grid-cols-2 gap-3">
          {!oneWay && (
            <>
              <Field label="Min nights" name="tripMin" error={err("tripMin")}>
                <input id="tripMin" type="number" inputMode="numeric" min={1} max={30} name="tripMin" defaultValue={initial.tripMin ?? "3"} className={input} {...aria("tripMin")} />
              </Field>
              <Field label="Max nights" name="tripMax" error={err("tripMax")}>
                <input id="tripMax" type="number" inputMode="numeric" min={1} max={30} name="tripMax" defaultValue={initial.tripMax ?? "7"} className={input} {...aria("tripMax")} />
              </Field>
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Travellers" name="adults" error={err("adults")}>
          <input id="adults" type="number" inputMode="numeric" min={1} max={9} name="adults" defaultValue={initial.adults ?? "1"} className={input} {...aria("adults")} />
        </Field>
        <Field label="Cabin" name="cabin">
          <select id="cabin" name="cabin" defaultValue={initial.cabin ?? "economy"} className={input}>
            {CABINS.map((c) => (
              <option key={c} value={c}>
                {c.replace("_", " ").replace(/^\w/, (x) => x.toUpperCase())}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Budget (total)" name="maxPrice" error={err("maxPrice")}>
          <input id="maxPrice" type="number" inputMode="decimal" min={1} name="maxPrice" defaultValue={initial.maxPrice ?? ""} placeholder="Any" className={input} {...aria("maxPrice")} />
        </Field>
        <Field label="Currency" name="currency">
          <select id="currency" name="currency" defaultValue={initial.currency ?? "EUR"} className={input}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" name="direct" value="1" defaultChecked={initial.direct === "1"} className="size-4 accent-accent" />
          Direct flights only
        </label>
        <button type="submit" className={`${btn.primary} sm:min-w-44`}>
          Hunt for deals
        </button>
      </div>
    </form>
  );
}
