import { MAX_DAYS_AHEAD } from "@/lib/search/schema";
import { cellKey, comparable, type Cell, type Observation } from "./date-matrix";

/**
 * Month view of fares already seen for an exact-date trip (Concept C price calendar).
 * Each departure day shows the lowest price a search actually returned for it, across the return dates checked.
 * Nothing is estimated: a day without an observation stays "unchecked".
 */
export type DayState = "blank" | "inert" | "unchecked" | "none" | "priced";

export interface CalendarDay {
  /** ISO date; empty for the leading/trailing blanks that pad the first and last week. */
  date: string;
  state: DayState;
  /** The cheapest observation for this departure day (priced days only). */
  obs?: Observation;
  /** The date pair that observation belongs to, used for the "show these flights" link. */
  cell?: { depart: string; ret?: string };
  /** False when the price cannot be compared with the original trip (different currency, kind, scope or sources). */
  comparable: boolean;
  /** Cheapest comparable price among every checked day in the window, not just this month. */
  lowest: boolean;
  /** The traveller's own trip: departure day, return day, or a night in between. */
  yours: "depart" | "return" | "between" | null;
}

export interface CalendarMonth {
  /** First day of the month, YYYY-MM-01. */
  month: string;
  weeks: CalendarDay[][];
}

const DAY = 86_400_000;
const utc = (s: string) => Date.parse(`${s}T00:00:00Z`);
const shift = (s: string, n: number) => new Date(utc(s) + n * DAY).toISOString().slice(0, 10);

export function moveMonth(month: string, by: number) {
  const d = new Date(utc(month));
  d.setUTCMonth(d.getUTCMonth() + by, 1);
  return d.toISOString().slice(0, 10);
}

/** Months (YYYY-MM-01) that contain at least one departure day in the window, in order. */
export function calendarMonths(cells: Cell[]): string[] {
  return [...new Set(cells.map((c) => `${c.depart.slice(0, 7)}-01`))].sort();
}

interface Pick {
  obs: Observation;
  cell: Cell;
  comparable: boolean;
}

/** Cheapest observation per departure day: comparable ones win over non-comparable ones, then the lowest price. */
function picksByDay(cells: Cell[], obs: Record<string, Observation | undefined>, base: Observation | undefined) {
  const picks = new Map<string, Pick>();
  const none = new Set<string>();
  for (const c of cells) {
    const o = obs[cellKey(c)];
    if (!o) continue;
    if (o.none) {
      none.add(c.depart);
      continue;
    }
    // The original trip is its own baseline; it is comparable with itself whenever its scope is known.
    const isBase = !c.dOff && !c.rOff;
    const ok = isBase ? comparable(o, o) : comparable(o, base);
    const prev = picks.get(c.depart);
    if (!prev || (ok && !prev.comparable) || (ok === prev.comparable && o.price < prev.obs.price)) picks.set(c.depart, { obs: o, cell: c, comparable: ok });
  }
  return { picks, none };
}

export function calendarMonth(
  month: string,
  { depart, ret, today, cells, obs }: { depart: string; ret?: string; today: string; cells: Cell[]; obs: Record<string, Observation | undefined> },
): CalendarMonth {
  const base = obs[cellKey({ depart, ret })];
  const { picks, none } = picksByDay(cells, obs, base);
  const lowest = Math.min(...[...picks.values()].filter((p) => p.comparable).map((p) => p.obs.price));
  const inWindow = new Set(cells.map((c) => c.depart));
  const horizon = shift(today, MAX_DAYS_AHEAD);

  const first = `${month.slice(0, 7)}-01`;
  const length = Math.round((utc(moveMonth(first, 1)) - utc(first)) / DAY);
  const lead = (new Date(utc(first)).getUTCDay() + 6) % 7; // Monday-first weeks
  const days: CalendarDay[] = Array.from({ length: lead }, () => ({ date: "", state: "blank", comparable: false, lowest: false, yours: null }));
  for (let i = 0; i < length; i++) {
    const date = shift(first, i);
    const yours = date === depart ? "depart" : date === ret ? "return" : ret && date > depart && date < ret ? "between" : null;
    const pick = picks.get(date);
    // Picks only exist for days inside the window; days the window does not cover, past days and days beyond the
    // booking horizon cannot be checked from here, so they stay inert rather than "unchecked".
    const state: DayState = pick ? "priced" : date < today || date > horizon || !inWindow.has(date) ? "inert" : none.has(date) ? "none" : "unchecked";
    days.push({
      date,
      state,
      obs: pick?.obs,
      cell: pick && { depart: pick.cell.depart, ret: pick.cell.ret },
      comparable: !!pick?.comparable,
      lowest: !!pick?.comparable && pick.obs.price === lowest,
      yours,
    });
  }
  while (days.length % 7) days.push({ date: "", state: "blank", comparable: false, lowest: false, yours: null });
  const weeks = Array.from({ length: days.length / 7 }, (_, w) => days.slice(w * 7, w * 7 + 7));
  return { month: first, weeks };
}
