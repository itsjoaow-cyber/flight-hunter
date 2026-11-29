"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createIndex, placeLocation, unknownPlace, type AirportData, type AirportIndex, type Place } from "@/lib/airports";
import { input as inputCls } from "./ui";

// The dataset (~80 KB gzipped) is fetched once per page load and searched locally: no per-keystroke requests.
let loader: Promise<AirportIndex> | null = null;
function loadIndex(): Promise<AirportIndex> {
  loader ??= fetch("/api/airports")
    .then((r) => {
      if (!r.ok) throw new Error(`airports ${r.status}`);
      return r.json() as Promise<AirportData>;
    })
    .then(createIndex)
    .catch((e) => {
      loader = null; // allow a retry on next mount
      throw e;
    });
  return loader;
}

export function useAirportIndex() {
  const [idx, setIdx] = useState<AirportIndex | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    loadIndex()
      .then((i) => alive && setIdx(i))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  return { idx, failed };
}

/** Resolve a code for display, before or after the dataset has loaded. */
export function resolvePlace(idx: AirportIndex | null, code: string): Place {
  if (!idx) return { ...unknownPlace(code), unknown: false, name: code };
  return idx.get(code) ?? unknownPlace(code);
}

function Sub({ p }: { p: Place }) {
  if (p.kind === "metro") return <>All airports · {p.airports!.join(", ")} · {p.country}</>;
  const area = p.metroName && p.metroName !== p.city ? ` · ${p.metroName} area` : "";
  return (
    <>
      {placeLocation(p)}
      {area}
    </>
  );
}

function CodeBox({ code, metro }: { code: string; metro?: boolean }) {
  return (
    <span
      className={`grid h-11 min-w-14 shrink-0 place-items-center rounded-lg px-2 font-mono text-base font-bold tracking-wide ${
        metro ? "bg-accent text-white" : "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
      }`}
    >
      {code}
    </span>
  );
}

export interface AirportPickerProps {
  id: string;
  label: string;
  place: Place | null;
  onChange: (p: Place) => void;
  idx: AirportIndex | null;
  failed: boolean;
  placeholder?: string;
  error?: string;
  exclude?: string[];
  /** Start in edit mode and focus (used after adding a destination). */
  startEditing?: boolean;
  onRemove?: () => void;
  /** Empty picker that appends a new item on each choice. */
  addMode?: boolean;
}

export function AirportPicker({ id, label, place, onChange, idx, failed, placeholder = "City or airport", error, exclude = [], startEditing, onRemove, addMode }: AirportPickerProps) {
  const [editing, setEditing] = useState(!place || !!startEditing);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<"input" | "button" | null>(startEditing ? "input" : null);
  const listId = useId();

  const results = useMemo(() => (idx && query.trim() ? idx.search(query, 8).filter((p) => !exclude.includes(p.code)) : []), [idx, query, exclude]);
  const open = editing && query.trim().length > 0;
  const metroShown = new Set(results.filter((r) => r.kind === "metro").map((r) => r.code));

  useEffect(() => {
    if (focusAfter.current === "input") inputRef.current?.focus();
    if (focusAfter.current === "button") buttonRef.current?.focus();
    focusAfter.current = null;
  });

  const choose = (p: Place) => {
    onChange(p);
    setQuery("");
    setActive(0);
    if (addMode) {
      // "Add destination" picker: the parent remounts it empty for the next one.
      return;
    }
    setEditing(false);
    focusAfter.current = "button";
  };

  const cancel = () => {
    setQuery("");
    if (place) {
      setEditing(false);
      focusAfter.current = "button";
    }
  };

  if (place && !editing)
    return (
      <div className="flex items-stretch gap-2">
        <button
          ref={buttonRef}
          type="button"
          id={id}
          onClick={() => {
            setEditing(true);
            focusAfter.current = "input";
          }}
          onKeyDown={(e) => {
            if (e.key.length === 1 && /\S/.test(e.key)) {
              setEditing(true);
              setQuery(e.key);
              focusAfter.current = "input";
              e.preventDefault();
            }
          }}
          aria-label={`${label}: ${place.name}, ${place.code}. Activate to change.`}
          className={`flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border bg-white px-2.5 py-2 text-left hover:border-accent dark:bg-zinc-900 ${
            error ? "border-red-500" : "border-zinc-300 dark:border-zinc-700"
          }`}
        >
          <CodeBox code={place.code} metro={place.kind === "metro"} />
          <span className="min-w-0">
            <span className="block font-medium leading-snug">{place.name}</span>
            <span className="block truncate text-xs text-zinc-500">
              <Sub p={place} />
            </span>
          </span>
        </button>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={`Remove ${place.name} (${place.code})`} className="grid w-11 shrink-0 place-items-center rounded-xl border border-zinc-300 text-lg text-zinc-500 hover:border-red-400 hover:text-red-600 dark:border-zinc-700">
            ×
          </button>
        )}
      </div>
    );

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        placeholder={idx || failed ? placeholder : "Loading airports…"}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onBlur={() => {
          if (!query) cancel();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && results.length) {
            e.preventDefault();
            setActive((a) => (a + 1) % results.length);
          } else if (e.key === "ArrowUp" && results.length) {
            e.preventDefault();
            setActive((a) => (a - 1 + results.length) % results.length);
          } else if (e.key === "Enter") {
            if (!query.trim()) {
              if (place) {
                e.preventDefault();
                cancel();
              }
              return;
            }
            e.preventDefault(); // never submit the form with half-typed text
            if (results[active]) choose(results[active]);
            else if (/^[A-Za-z]{3}$/.test(query.trim()) && (failed || !results.length)) choose(unknownPlace(query.trim()));
          } else if (e.key === "Escape") {
            e.preventDefault();
            if (query) setQuery("");
            else cancel();
          }
        }}
        className={`${inputCls} min-h-14`}
      />
      {failed && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Airport suggestions are unavailable. Type a 3-letter code and press Enter.</p>}
      <p className="sr-only" aria-live="polite">
        {open ? `${results.length} suggestion${results.length === 1 ? "" : "s"}` : ""}
      </p>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute left-0 right-0 z-30 mt-1 max-h-[60vh] overflow-auto rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
        >
          {results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-zinc-500" role="presentation">
              {idx ? "No matching airports. Try a city, airport name or 3-letter code." : "Loading airports…"}
            </li>
          ) : (
            results.map((p, i) => (
              <li
                key={p.code}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(p)}
                className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 ${i === active ? "bg-accent-soft dark:bg-orange-950/60" : ""} ${
                  p.metro && metroShown.has(p.metro) ? "pl-6" : ""
                }`}
              >
                <CodeBox code={p.code} metro={p.kind === "metro"} />
                <span className="min-w-0">
                  <span className="block font-medium leading-snug">{p.name}</span>
                  <span className="block truncate text-xs text-zinc-500">
                    <Sub p={p} />
                  </span>
                </span>
              </li>
            ))
          )}
        </ul>
      )}
      {place && (
        <p className="mt-1 text-xs text-zinc-500">
          Currently {place.name} ({place.code}). Press Escape to keep it.
        </p>
      )}
    </div>
  );
}
