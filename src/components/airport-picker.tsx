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
        metro ? "bg-accent text-white" : "bg-soft text-ink"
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
  /**
   * Concept C desktop home panel (Figma 2:2, 2:176): from `xl` a chosen place shows as a large airport/metro code with its
   * name underneath, aligned to the panel's left ("start", From) or right ("end", To) edge. Below `xl` it looks as before.
   */
  display?: "default" | "code-start" | "code-end";
}

export function AirportPicker({ id, label, place, onChange, idx, failed, placeholder = "City or airport", error, exclude = [], startEditing, onRemove, addMode, display = "default" }: AirportPickerProps) {
  const [editing, setEditing] = useState(!place || !!startEditing);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[] | null>(null); // read on focus, so the server render matches
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<"input" | "button" | null>(startEditing ? "input" : null);
  const listId = useId();

  const code = display !== "default";
  const end = display === "code-end";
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
          className={`flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border bg-surface px-2.5 py-2 text-left transition-colors hover:border-accent ${
            error ? "border-red-500" : "border-line"
          } ${code ? `xl:flex-col xl:gap-1 xl:border-transparent xl:bg-transparent xl:px-0 xl:py-1 group/place xl:hover:border-transparent ${end ? "xl:items-end xl:text-right" : "xl:items-start"}` : ""}`}
        >
          <span className={code ? "contents xl:hidden" : "contents"}>
            <CodeBox code={place.code} metro={place.kind === "metro"} />
          </span>
          {code && (
            <span aria-hidden className="hidden text-code-xl text-ink transition-colors group-hover/place:text-accent-strong xl:block">
              {place.code}
            </span>
          )}
          <span className={code ? "min-w-0 xl:max-w-full" : "min-w-0"}>
            <span className={`block font-medium leading-snug max-md:line-clamp-2 max-md:text-[0.9375rem] ${code ? "xl:truncate xl:text-body xl:font-normal xl:text-muted" : ""}`}>
              {code ? (
                <>
                  <span className="xl:hidden">{place.name}</span>
                  {/* Figma 2:2: "New York, all airports" / "Lisbon" under the code. */}
                  <span className="hidden xl:inline">{place.kind === "metro" ? `${place.city}, all airports` : place.city || place.name}</span>
                </>
              ) : (
                place.name
              )}
            </span>
            <span className={`block truncate text-xs text-muted ${code ? "xl:hidden" : ""}`}>
              <Sub p={place} />
            </span>
          </span>
        </button>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={`Remove ${place.name} (${place.code})`} className={`grid w-11 shrink-0 place-items-center rounded-xl border border-line text-lg text-muted hover:border-red-400 hover:text-red-600 ${code ? "xl:hidden" : ""}`}>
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
        className={`${inputCls} min-h-14 ${code ? `xl:min-h-[4.25rem] xl:rounded-2xl xl:bg-soft/40 xl:px-4 xl:text-[1.0625rem] ${end ? "xl:text-right" : ""}` : ""}`}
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
          className={`absolute left-0 right-0 z-30 mt-1 max-h-[60vh] overflow-auto rounded-xl border border-line bg-surface p-1 shadow-xl ${code ? `xl:w-[24rem] ${end ? "xl:left-auto" : "xl:right-auto"}` : ""}`}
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
