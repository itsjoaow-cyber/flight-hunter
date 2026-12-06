"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createIndex, normalize, placeLocation, unknownPlace, type AirportData, type AirportIndex, type Place } from "@/lib/airports";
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

const RECENT_KEY = "nip:recent-places";
function readRecent(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((c): c is string => typeof c === "string" && /^[A-Z]{3}$/.test(c)).slice(0, 5) : [];
  } catch {
    return []; // storage blocked (private mode) or corrupt
  }
}
function saveRecent(code: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([code, ...readRecent().filter((c) => c !== code)].slice(0, 5)));
  } catch {}
}

/** Bold the part of `text` that the query matched, ignoring case and accents ("sao" marks "São"). */
export function Highlight({ text, query }: { text: string; query: string }) {
  const q = normalize(query);
  if (!q) return <>{text}</>;
  // Fold char by char so positions in the folded string map back to the original.
  const map: number[] = [];
  let folded = "";
  [...text].forEach((ch, i) => {
    const f = normalize(ch) || " ";
    for (const c of f) {
      if (c === " " && folded.endsWith(" ")) continue; // normalize() collapses runs of separators
      folded += c;
      map.push(i);
    }
  });
  const chars = [...text];
  let at = -1;
  for (let i = folded.indexOf(q); i >= 0; i = folded.indexOf(q, i + 1))
    if (i === 0 || folded[i - 1] === " ") {
      at = i;
      break;
    }
  if (at < 0) return <>{text}</>;
  const start = map[at];
  const end = map[at + q.length - 1] + 1;
  return (
    <>
      {chars.slice(0, start).join("")}
      <mark className="bg-transparent font-bold text-accent-strong">{chars.slice(start, end).join("")}</mark>
      {chars.slice(end).join("")}
    </>
  );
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
        metro ? "bg-accent text-on-accent" : "bg-soft text-ink"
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
  const [recent, setRecent] = useState<string[] | null>(null); // read on focus, so the server render matches
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<"input" | "button" | null>(startEditing ? "input" : null);
  const listId = useId();

  const typed = query.trim().length > 0;
  const results = useMemo(
    () =>
      !idx ? [] : typed ? idx.search(query, 8).filter((p) => !exclude.includes(p.code)) : (recent ?? []).map((c) => idx.get(c)).filter((p): p is Place => !!p && !exclude.includes(p.code)),
    [idx, query, typed, exclude, recent],
  );
  const open = editing && (typed || (recent !== null && results.length > 0));
  const metroShown = new Set(results.filter((r) => r.kind === "metro").map((r) => r.code));

  useEffect(() => {
    if (focusAfter.current === "input") inputRef.current?.focus();
    if (focusAfter.current === "button") buttonRef.current?.focus();
    focusAfter.current = null;
  });

  const choose = (p: Place) => {
    if (!p.unknown) saveRecent(p.code);
    setRecent(null);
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
    setRecent(null);
    if (place) {
      setEditing(false);
      focusAfter.current = "button";
    }
  };

  if (place && !editing)
    return (
      <div className="flex min-w-0 items-stretch gap-2">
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
          // Self-reference: the name comes from the content below, not from the field's "From"/"To" <label>.
          aria-labelledby={id}
          className={`flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border bg-surface px-2.5 py-2 text-left transition-colors hover:border-accent ${
            error ? "border-red-500" : "border-line"
          }`}
        >
          {/* Named by its own content plus screen-reader-only context, so the visible text stays inside the accessible name (WCAG 2.5.3). */}
          <span className="sr-only">{label}: </span>
          <CodeBox code={place.code} metro={place.kind === "metro"} />
          <span className="min-w-0">
            <span className="block font-medium leading-snug">{place.name}</span>
            <span className="block truncate text-xs text-muted">
              <Sub p={place} />
            </span>
          </span>
          <span className="sr-only">. Activate to change.</span>
        </button>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={`Remove ${place.name} (${place.code})`} className="grid w-11 shrink-0 place-items-center rounded-xl border border-line text-lg text-muted hover:border-red-400 hover:text-red-600">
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
        // Options keep focus on mousedown, so a blur means the user left: close the list instead of leaving it over the next fields.
        onBlur={cancel}
        // Recents only for an empty field, with nothing pre-selected: Enter must never silently replace a chosen place.
        onFocus={() => {
          if (!place && !query) {
            setRecent(readRecent());
            setActive(-1);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && results.length) {
            e.preventDefault();
            setActive((a) => (a + 1 + results.length) % results.length);
          } else if (e.key === "ArrowUp" && results.length) {
            e.preventDefault();
            setActive((a) => (a <= 0 ? results.length - 1 : a - 1));
          } else if (e.key === "Enter") {
            if (!query.trim()) {
              if (open && results[active]) {
                e.preventDefault();
                choose(results[active]);
              } else if (place) {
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
            if (query) {
              setQuery("");
              setRecent(null); // close, rather than flipping to the recents list
            } else cancel();
          }
        }}
        className={`${inputCls} min-h-14`}
      />
      {failed && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Airport suggestions are unavailable. Type a 3-letter code and press Enter.</p>}
      <p className="sr-only" aria-live="polite">
        {open ? `${results.length} ${typed ? "suggestion" : "recent place"}${results.length === 1 ? "" : "s"}` : ""}
      </p>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={typed ? `${label} suggestions` : `Recent places for ${label}`}
          className="absolute left-0 right-0 z-30 mt-1 max-h-[60vh] overflow-auto rounded-xl border border-line bg-surface p-1 shadow-xl"
        >
          {results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-muted" role="presentation">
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
                className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 ${i === active ? "bg-accent-soft" : ""} ${
                  p.metro && metroShown.has(p.metro) ? "pl-6" : ""
                }`}
              >
                <CodeBox code={p.code} metro={p.kind === "metro"} />
                <span className="min-w-0">
                  <span className="block font-medium leading-snug">
                    <Highlight text={p.name} query={query} />
                  </span>
                  <span className="block truncate text-xs text-muted">
                    <Sub p={p} />
                  </span>
                </span>
                {!typed && i === 0 && <span className="ml-auto shrink-0 text-[11px] uppercase tracking-wide text-muted">Recent</span>}
              </li>
            ))
          )}
        </ul>
      )}
      {place && (
        <p className="mt-1 text-xs text-muted">
          Currently {place.name} ({place.code}). Press Escape to keep it.
        </p>
      )}
    </div>
  );
}
