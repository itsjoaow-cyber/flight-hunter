/**
 * Weekend Hunter: a deterministic long-weekend planner. No provider calls and no prices.
 * It computes trip windows (exact dates) around weekends and US federal holidays; each window
 * becomes a normal exact-date "anywhere" search only when the traveller opens it.
 */

export interface Holiday {
  /** The day off (observed date when the holiday falls on a weekend). */
  date: string;
  name: string;
  /** True when `date` is shifted from the actual holiday because it falls on a weekend. */
  observed: boolean;
}

export interface TripWindow {
  depart: string;
  return: string;
  nights: number;
  /** Consecutive calendar days away, counting both travel days. */
  daysAway: number;
  /** Weekdays in the trip (travel days included) that are not federal holidays. */
  weekdaysOff: string[];
}

export interface WeekendPlan {
  id: string;
  kind: "holiday" | "weekend";
  /** Holiday name, or "Weekend" for an ordinary Saturday–Sunday. */
  title: string;
  /** The holiday (or the Saturday for an ordinary weekend). */
  anchor: string;
  observed: boolean;
  /** Best options by weekdays off: each one gives strictly more days away than the one before. */
  options: TripWindow[];
}

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const toTime = (d: string) => Date.parse(`${d}T00:00:00Z`);
const dow = (t: number) => new Date(t).getUTCDay();
const isWeekendDay = (t: number) => dow(t) === 0 || dow(t) === 6;

/** The nth (1-based) given weekday of a month; n = -1 means the last one. Month is 0-based. */
function nthWeekday(year: number, month: number, weekday: number, n: number): number {
  if (n > 0) {
    const first = Date.UTC(year, month, 1);
    return first + (((weekday - dow(first) + 7) % 7) + (n - 1) * 7) * DAY;
  }
  const last = Date.UTC(year, month + 1, 0);
  return last - ((dow(last) - weekday + 7) % 7) * DAY;
}

/** Fixed-date holidays move to Friday when on a Saturday and to Monday when on a Sunday (5 U.S.C. 6103 and OPM practice). */
function fixed(year: number, month: number, day: number, name: string): Holiday {
  const t = Date.UTC(year, month, day);
  const shift = dow(t) === 6 ? -1 : dow(t) === 0 ? 1 : 0;
  return { date: iso(t + shift * DAY), name, observed: shift !== 0 };
}

/** The eleven U.S. federal holidays for a year, as observed days off, in date order. */
export function usFederalHolidays(year: number): Holiday[] {
  const floating = (month: number, weekday: number, n: number, name: string): Holiday => ({ date: iso(nthWeekday(year, month, weekday, n)), name, observed: false });
  return [
    fixed(year, 0, 1, "New Year's Day"),
    floating(0, 1, 3, "Martin Luther King Jr. Day"),
    floating(1, 1, 3, "Presidents' Day"),
    floating(4, 1, -1, "Memorial Day"),
    fixed(year, 5, 19, "Juneteenth"),
    fixed(year, 6, 4, "Independence Day"),
    floating(8, 1, 1, "Labor Day"),
    floating(9, 1, 2, "Columbus Day / Indigenous Peoples' Day"),
    fixed(year, 10, 11, "Veterans Day"),
    floating(10, 4, 4, "Thanksgiving"),
    fixed(year, 11, 25, "Christmas Day"),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** Holidays from `from` to `to` inclusive, including next year's New Year's Day observed on Dec 31. */
function holidaysBetween(from: number, to: number): Holiday[] {
  const years = new Set([new Date(from).getUTCFullYear() - 1, new Date(from).getUTCFullYear(), new Date(to).getUTCFullYear(), new Date(to).getUTCFullYear() + 1]);
  const seen = new Map<string, Holiday>();
  for (const y of years) for (const h of usFederalHolidays(y)) if (toTime(h.date) >= from && toTime(h.date) <= to) seen.set(h.date, h);
  return [...seen.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function windowOf(depart: number, ret: number, holidays: Set<string>): TripWindow {
  const weekdaysOff: string[] = [];
  for (let t = depart; t <= ret; t += DAY) if (!isWeekendDay(t) && !holidays.has(iso(t))) weekdaysOff.push(iso(t));
  const nights = Math.round((ret - depart) / DAY);
  return { depart: iso(depart), return: iso(ret), nights, daysAway: nights + 1, weekdaysOff };
}

/**
 * Pareto-best trips containing `anchor`: for 0..maxWeekdays weekdays off, the trip with the most days away.
 * An option is kept only if it adds days over the cheaper one. Ties prefer leaving earlier (the natural Friday start).
 */
export function tripOptions(anchor: string, holidays: Set<string>, { earliest, maxWeekdays = 2, minNights = 1, reach = 6 }: { earliest: string; maxWeekdays?: number; minNights?: number; reach?: number }): TripWindow[] {
  const a = toTime(anchor);
  const first = toTime(earliest);
  const best: (TripWindow | undefined)[] = [];
  for (let d = a - reach * DAY; d <= a; d += DAY) {
    if (d < first) continue;
    for (let r = a; r <= a + reach * DAY; r += DAY) {
      const w = windowOf(d, r, holidays);
      if (w.nights < minNights || w.weekdaysOff.length > maxWeekdays) continue;
      const cur = best[w.weekdaysOff.length];
      if (!cur || w.daysAway > cur.daysAway) best[w.weekdaysOff.length] = w;
    }
  }
  const out: TripWindow[] = [];
  for (const w of best) if (w && (!out.length || w.daysAway > out.at(-1)!.daysAway)) out.push(w);
  return out;
}

/**
 * Upcoming plans: every federal-holiday long weekend in the horizon, plus the next ordinary weekends.
 * Departures start tomorrow (UTC), matching Surprise Me; nothing is offered beyond the search date limit.
 */
export function planWeekends(now = new Date(), { horizonDays = 180, weekends = 6 }: { horizonDays?: number; weekends?: number } = {}): WeekendPlan[] {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + DAY;
  const end = start + horizonDays * DAY;
  const earliest = iso(start);
  // Look a week past the horizon so a trip near the edge still sees the holiday that makes it long.
  const hol = holidaysBetween(start - 7 * DAY, end + 7 * DAY);
  const holSet = new Set(hol.map((h) => h.date));

  const plans: WeekendPlan[] = [];
  for (const h of hol) {
    const t = toTime(h.date);
    if (t < start || t > end) continue;
    const options = tripOptions(h.date, holSet, { earliest });
    if (options.length) plans.push({ id: `h-${h.date}`, kind: "holiday", title: h.name, anchor: h.date, observed: h.observed, options });
  }

  // Ordinary weekends: Saturdays whose Fri–Mon span has no holiday (those are covered above).
  let sat = start + ((6 - dow(start) + 7) % 7) * DAY;
  let count = 0;
  for (; count < weekends && sat <= end; sat += 7 * DAY) {
    const near = [-1, 0, 1, 2].some((k) => holSet.has(iso(sat + k * DAY)));
    if (near) continue;
    const options = tripOptions(iso(sat), holSet, { earliest, maxWeekdays: 1, reach: 2 });
    if (!options.length) continue;
    plans.push({ id: `w-${iso(sat)}`, kind: "weekend", title: "Weekend", anchor: iso(sat), observed: false, options });
    count++;
  }
  return plans.sort((a, b) => a.anchor.localeCompare(b.anchor));
}

/** Query for the existing exact-date search with destination "anywhere" (Google Flights Explore). */
export function huntParams(origin: string, w: TripWindow, extra: { adults?: number; currency?: string; market?: string } = {}): URLSearchParams {
  const p = new URLSearchParams({ origin, to: "ANY", dateMode: "exact", depart: w.depart, return: w.return, adults: String(extra.adults ?? 1) });
  if (extra.currency) p.set("currency", extra.currency);
  if (extra.market) p.set("market", extra.market);
  return p;
}
