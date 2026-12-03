import { MAX_DAYS_AHEAD } from "@/lib/search/schema";
import type { DataKind, PriceCoverage } from "@/lib/types";

/** Days the departure / return may move: earlier and later, independently (asymmetric flexibility). */
export interface Flex {
  depEarlier: number;
  depLater: number;
  retEarlier: number;
  retLater: number;
}
export const MAX_FLEX = 7;
/** Alternative date pairs priced per click. */
export const DATE_CHECK_BATCH = 4;

export interface Cell {
  depart: string;
  /** Absent for one-way trips (a single row of departure dates). */
  ret?: string;
  dOff: number;
  rOff: number;
}

/** A fare actually seen for one date pair: never estimated, never filled in. */
export interface Observation {
  price: number;
  currency: string;
  dataKind: DataKind;
  /** Missing legacy observations are unknown and cannot support a savings claim. */
  priceCoverage?: PriceCoverage;
  observedAt: string;
  /** True when the search ran and returned no matching flights. */
  none?: boolean;
  /**
   * Sorted ids of the sources that searched this date pair (whether or not each returned fares): savings are only
   * computed between cells with the same coverage. Which source supplied the cheapest fare may differ, as it would on
   * any comparison site; what must not differ is which sources were asked.
   */
  sources?: string;
}

const DAY = 86_400_000;
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
export const nights = (c: { depart: string; ret?: string }) => (c.ret ? Math.round((Date.parse(c.ret) - Date.parse(c.depart)) / DAY) : 0);
export const cellKey = (c: { depart: string; ret?: string }) => `${c.depart}/${c.ret ?? ""}`;

export function clampFlex(f: Partial<Flex>): Flex {
  const n = (v: unknown) => Math.max(0, Math.min(MAX_FLEX, Math.floor(Number(v) || 0)));
  return { depEarlier: n(f.depEarlier), depLater: n(f.depLater), retEarlier: n(f.retEarlier), retLater: n(f.retLater) };
}

/** "±3 both", "±2 departure only" presets as a Flex. */
export function presetFlex(days: number, mode: "both" | "depart" | "return"): Flex {
  const d = mode === "return" ? 0 : days;
  const r = mode === "depart" ? 0 : days;
  return clampFlex({ depEarlier: d, depLater: d, retEarlier: r, retLater: r });
}

/** `?flex=3` (both dates ±3) or `?flex=2,0,0,3` (leave earlier, leave later, return earlier, return later). */
export function parseFlex(v: string | undefined): Flex | undefined {
  if (!v) return undefined;
  const parts = v.split(",").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return undefined;
  const f = parts.length === 4 ? clampFlex({ depEarlier: parts[0], depLater: parts[1], retEarlier: parts[2], retLater: parts[3] }) : parts.length === 1 ? presetFlex(parts[0], "both") : undefined;
  return f && Object.values(f).some(Boolean) ? f : undefined;
}

/** Rows of departure dates and columns of return dates around the original trip. Drops past departures, dates beyond the booking horizon and returns not after departure. */
export function matrixAxes(depart: string, ret: string | undefined, flex: Flex, today: string) {
  const horizon = shift(today, MAX_DAYS_AHEAD);
  const range = (base: string, before: number, after: number) => Array.from({ length: before + after + 1 }, (_, i) => ({ date: shift(base, i - before), off: i - before })).filter((x) => x.date <= horizon);
  const rows = range(depart, flex.depEarlier, flex.depLater).filter((r) => r.date >= today);
  const cols = ret ? range(ret, flex.retEarlier, flex.retLater) : [];
  return { rows, cols };
}

export function matrixCells(depart: string, ret: string | undefined, flex: Flex, today: string): Cell[] {
  const { rows, cols } = matrixAxes(depart, ret, flex, today);
  if (!ret) return rows.map((r) => ({ depart: r.date, dOff: r.off, rOff: 0 }));
  return rows.flatMap((r) => cols.filter((c) => c.date > r.date).map((c) => ({ depart: r.date, ret: c.date, dOff: r.off, rOff: c.off })));
}

/**
 * Order in which to spend searches on unchecked cells: smallest change to the trip first, single-date moves
 * before moving both, and keeping the trip length before changing it. Deterministic so a page reload picks the same cells.
 */
export function prioritize(cells: Cell[]): Cell[] {
  const cost = (c: Cell) => Math.abs(c.dOff) + Math.abs(c.rOff) + (c.dOff && c.rOff ? 0.5 : 0) + (c.dOff !== c.rOff ? 0.25 : 0);
  return [...cells].filter((c) => c.dOff || c.rOff).sort((a, b) => cost(a) - cost(b) || a.dOff - b.dOff || a.rOff - b.rOff);
}

const coverageOf = (o: Observation) => o.priceCoverage ?? "unknown";

/** Cells that can be compared with the original: a known scope, same currency, data kind, scope and searched sources. */
export function comparable(o: Observation | undefined, base: Observation | undefined): o is Observation {
  return (
    !!o &&
    !o.none &&
    !!base &&
    !base.none &&
    coverageOf(o) !== "unknown" &&
    coverageOf(base) !== "unknown" &&
    o.currency === base.currency &&
    o.dataKind === base.dataKind &&
    coverageOf(o) === coverageOf(base) &&
    o.sources === base.sources
  );
}

const dayWord = (n: number) => `${Math.abs(n)} day${Math.abs(n) === 1 ? "" : "s"}`;
/** "Leave 2 days earlier and return 1 day later" */
export function describeShift(c: Pick<Cell, "dOff" | "rOff" | "ret">): string {
  const parts: string[] = [];
  if (c.dOff) parts.push(`leave ${dayWord(c.dOff)} ${c.dOff < 0 ? "earlier" : "later"}`);
  if (c.ret && c.rOff) parts.push(`return ${dayWord(c.rOff)} ${c.rOff < 0 ? "earlier" : "later"}`);
  const s = parts.join(" and ") || "keep your dates";
  return s[0].toUpperCase() + s.slice(1);
}

export interface Saving {
  cell: Cell;
  obs: Observation;
  amount: number;
  percent: number;
}

/** Cheapest comparable cell that beats the original, or null. Only observed prices take part. */
export function bestSaving(cells: Cell[], obs: Record<string, Observation | undefined>, original: Cell): Saving | null {
  const base = obs[cellKey(original)];
  let best: Saving | null = null;
  for (const c of cells) {
    const o = obs[cellKey(c)];
    if (!comparable(o, base) || o.price >= base!.price) continue;
    const amount = base!.price - o.price;
    if (!best || o.price < best.obs.price) best = { cell: c, obs: o, amount, percent: Math.round((amount / base!.price) * 100) };
  }
  return best;
}
