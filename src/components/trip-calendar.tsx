"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_DAYS_AHEAD, MAX_WINDOW_DAYS, type SearchErrors } from "@/lib/search/schema";

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const date = (s: string) => new Date(s + "T00:00:00Z");
const shift = (s: string, n: number) => iso(new Date(date(s).getTime() + n * DAY));
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortLabel = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const valid = (s?: string): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(date(s).getTime()) && iso(date(s)) === s;

function moveMonth(month: string, by: number) {
  const d = date(month);
  d.setUTCMonth(d.getUTCMonth() + by);
  return iso(d);
}

export function TripCalendar({ initial, flexible, oneWay, errors }: {
  initial: Record<string, string>; flexible: boolean; oneWay: boolean; errors: SearchErrors;
}) {
  const fields = useRef<HTMLDivElement>(null);
  const today = iso(new Date());
  const last = shift(today, MAX_DAYS_AHEAD);
  const names = flexible ? ["from", "until"] : ["depart", "return"];
  const labels = flexible ? ["Earliest departure", "Latest departure"] : ["Departure", "Return"];
  const paired = flexible || !oneWay;
  const [start, setStart] = useState(valid(initial[names[0]]) ? initial[names[0]] : shift(today, flexible ? 14 : 30));
  const [end, setEnd] = useState(valid(initial[names[1]]) ? initial[names[1]] : shift(today, flexible ? 60 : 37));
  const [active, setActive] = useState<0 | 1 | null>(null);
  const [month, setMonth] = useState(start.slice(0, 7) + "-01");
  const [hover, setHover] = useState("");
  const pickingEnd = active === 1 && paired;
  const earliest = pickingEnd ? start : today;
  const latest = pickingEnd && flexible && shift(start, MAX_WINDOW_DAYS) < last ? shift(start, MAX_WINDOW_DAYS) : last;
  const first = date(month);
  const offset = (first.getUTCDay() + 6) % 7;
  const days = date(moveMonth(month, 1)).getTime() - first.getTime();
  const rangeEnd = pickingEnd && hover ? hover : end;
  const grid = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  // Single tab stop in the grid: the date being edited when it is in view, else the first enabled day.
  const wanted = pickingEnd ? end : start;
  const inMonth = (d: string) => d.slice(0, 7) === month.slice(0, 7);
  const focusDay = inMonth(wanted) && wanted >= earliest && wanted <= latest ? wanted : earliest > month ? earliest : month;

  useEffect(() => {
    if (active === null) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setActive(null); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [active]);

  // Move focus into the grid when the panel opens or switches to picking the return date.
  useEffect(() => {
    if (active !== null) grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }, [active]);

  function close() {
    fields.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
    setActive(null);
  }

  function select(value: string) {
    setHover("");
    if (pickingEnd) {
      setEnd(value);
      close();
    } else {
      setStart(value);
      if (end < value || (flexible && end > shift(value, MAX_WINDOW_DAYS))) setEnd(value);
      if (paired) setActive(1);
      else close();
    }
  }

  const anchor = month > today ? month : today;
  const friday = shift(anchor, (5 - date(anchor).getUTCDay() + 7) % 7);
  const monday = shift(friday, 3);

  function weekend() {
    setStart(friday);
    setEnd(monday);
    close();
    setHover("");
  }

  // Close on a click or tab outside. Not on a bare blur: a month button that becomes disabled (reaching this month) drops focus too.
  return <section ref={root} className="trip-calendar" aria-label="Travel dates" onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setActive(null); }}>
    <div className="trip-date-fields" ref={fields}>
      {names.slice(0, paired ? 2 : 1).map((name, i) => {
        const value = i ? end : start;
        return <div key={name}>
          <input type="hidden" name={name} value={value} />
          <button type="button" aria-expanded={active === i} className="trip-date" aria-describedby={errors[name] ? `${name}-error` : undefined} onClick={() => {
            setMonth(value.slice(0, 7) + "-01");
            setHover("");
            setActive(active === i ? null : i as 0 | 1);
          }}><span>{labels[i]}</span><strong>{shortLabel.format(date(value))}</strong></button>
          {errors[name] && <p id={`${name}-error`} role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">{errors[name]}</p>}
        </div>;
      })}
    </div>
    {active !== null && (active === 0 || paired) && <div className="trip-panel" onKeyDown={e => {
      if (e.key === "Escape") {
        e.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
        setActive(null);
      }
    }}>
      <div className="trip-month"><button type="button" aria-label="Previous month" disabled={month.slice(0,7) <= earliest.slice(0,7)} onClick={() => setMonth(moveMonth(month,-1))}>‹</button>
        <strong aria-live="polite">{monthLabel.format(first)}</strong>
        <button type="button" aria-label="Next month" disabled={month.slice(0,7) >= latest.slice(0,7)} onClick={() => setMonth(moveMonth(month,1))}>›</button></div>
      <div className="trip-grid" ref={grid} role="group" aria-label={`${pickingEnd ? labels[1] : labels[0]}: choose a day`} onKeyDown={e => {
        const delta: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, PageUp: -28, PageDown: 28 };
        const value = (e.target as HTMLElement).dataset.day;
        if (!value || !(e.key in delta)) return;
        e.preventDefault();
        const target = shift(value, delta[e.key]);
        if (target < earliest || target > latest) return;
        const grid = e.currentTarget;
        setMonth(target.slice(0, 7) + "-01");
        requestAnimationFrame(() => grid.querySelector<HTMLButtonElement>(`[data-day="${target}"]`)?.focus());
      }} onMouseLeave={() => setHover("")}>
        {["Mo","Tu","We","Th","Fr","Sa","Su"].map(d => <span key={d} className="trip-weekday">{d}</span>)}
        {Array.from({length: offset}, (_, i) => <span key={"space"+i} />)}
        {Array.from({length: days / DAY}, (_, i) => {
          const d = shift(month,i);
          const edge = d === start || (paired && d === end);
          const inRange = paired && d > start && d < rangeEnd;
          const role = d === start ? `, ${labels[0].toLowerCase()}` : paired && d === end ? `, ${labels[1].toLowerCase()}` : inRange ? ", in selected range" : "";
          return <button key={d} data-day={d} type="button" tabIndex={d === focusDay ? 0 : -1} disabled={d < earliest || d > latest} aria-label={dayLabel.format(date(d)) + role}
            aria-pressed={edge} aria-current={d === today ? "date" : undefined}
            data-range={inRange} data-weekend={(offset+i)%7 >= 5}
            onMouseEnter={() => setHover(d)} onClick={() => select(d)}>{i+1}</button>;
        })}
      </div>
      <div className="trip-footer"><span aria-live="polite">{pickingEnd ? labels[1] : labels[0]}{paired && !flexible && end >= start ? " · " + ((date(end).getTime()-date(start).getTime())/DAY) + " nights" : ""}</span>
        {paired && !flexible && <button type="button" onClick={weekend} disabled={monday > last}>Fri–Mon weekend</button>}</div>
    </div>}
  </section>;
}
