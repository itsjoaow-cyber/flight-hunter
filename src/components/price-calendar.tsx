"use client";

import Link from "next/link";
import { useState } from "react";
import { PRICE_COVERAGE_LABEL } from "@/lib/deals/compare";
import { nights, type Cell, type Observation } from "@/lib/deals/date-matrix";
import { calendarMonth, calendarMonths, type CalendarDay } from "@/lib/deals/price-calendar";
import { formatMoney, timeAgo } from "@/lib/format";

const utc = (s: string) => new Date(`${s}T00:00:00Z`);
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const WEEKDAYS = [["M", "Monday"], ["T", "Tuesday"], ["W", "Wednesday"], ["T", "Thursday"], ["F", "Friday"], ["S", "Saturday"], ["S", "Sunday"]] as const;
/** Cell price: whole fares drop ".00"; cents are kept, because a fare is never rounded. */
const compact = (n: number, c: string) => formatMoney(n, c).replace(/\.00$/, "");

/**
 * Concept C price calendar: one month of departure days, each showing the lowest fare a search actually returned
 * for that day (across the return dates checked). It spends no searches; unchecked days say so.
 */
export function PriceCalendar({ query, depart, ret, today, cells, obs }: {
  /** The current search's query string; day links reuse it with new dates. */
  query: string;
  depart: string;
  ret?: string;
  today: string;
  /** The date window around the trip (from `matrixCells`). */
  cells: Cell[];
  /** Fares already seen for those date pairs. */
  obs: Record<string, Observation | undefined>;
}) {
  const months = calendarMonths(cells);
  const home = `${depart.slice(0, 7)}-01`;
  const [month, setMonth] = useState(months.includes(home) ? home : (months[0] ?? home));
  const view = calendarMonth(month, { depart, ret, today, cells, obs });
  const at = months.indexOf(month);
  const checked = view.weeks.flat().filter((d) => d.state === "priced").length;

  const href = (c: { depart: string; ret?: string }) => {
    const p = new URLSearchParams(query);
    p.set("depart", c.depart);
    if (c.ret) p.set("return", c.ret);
    else p.delete("return");
    p.delete("flex");
    return `/search?${p}`;
  };

  function describe(d: CalendarDay) {
    const parts = [dayLabel.format(utc(d.date))];
    if (d.yours === "depart") parts.push("your departure");
    if (d.yours === "return") parts.push("your return");
    if (d.yours === "between") parts.push("during your trip");
    if (d.state === "priced" && d.obs && d.cell) {
      const o = d.obs;
      parts.push(`lowest fare seen ${formatMoney(o.price, o.currency)}${d.cell.ret ? ` returning ${dayLabel.format(utc(d.cell.ret))}, ${nights(d.cell)} nights` : ""}`);
      parts.push(PRICE_COVERAGE_LABEL[o.priceCoverage ?? "unknown"]);
      parts.push(`${o.dataKind} price, seen ${timeAgo(o.observedAt)}`);
      if (!d.comparable) parts.push("not compared with your dates");
      if (d.lowest) parts.push("lowest comparable price checked");
    } else if (d.state === "none") parts.push("searched, no flights found");
    else if (d.state === "unchecked") parts.push("not checked yet");
    else parts.push("not in the checked window");
    return parts.join(", ");
  }

  function renderDay(d: CalendarDay, i: number) {
    if (d.state === "blank") return <td key={`b${i}`} className="p-0.5" aria-hidden="true" />;
    const mine = d.yours === "depart" || d.yours === "return";
    const shell =
      mine ? "border-accent bg-accent text-on-accent"
      : d.yours === "between" ? "border-accent/40 bg-accent-soft text-ink"
      : d.state === "priced" ? "border-line bg-raised text-ink"
      : d.state === "inert" ? "border-transparent text-muted"
      : "border-dashed border-line text-muted";
    const priceTone = mine ? "" : d.lowest ? "font-bold text-accent-strong" : "text-muted";
    const body = (
      <span className={`grid min-h-11 place-items-center rounded-control border px-0.5 py-1 leading-none transition-colors ${shell}`}>
        <span className="text-body font-medium leading-tight">{utc(d.date).getUTCDate()}</span>
        <span className={`text-[10px] leading-tight ${priceTone}`}>
          {d.state === "priced" && d.obs ? (
            <>
              {compact(d.obs.price, d.obs.currency)}
              {!d.comparable && <span aria-hidden="true">*</span>}
            </>
          ) : d.state === "none" ? "none" : d.state === "unchecked" ? "–" : " "}
        </span>
      </span>
    );
    const label = describe(d);
    return (
      <td key={d.date} className="p-0.5" aria-current={mine ? "date" : undefined}>
        {d.state === "priced" && d.cell ? (
          <Link prefetch={false} rel="nofollow" href={href(d.cell)} aria-label={`${label}. Show these flights`} className="block rounded-control hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            {body}
          </Link>
        ) : (
          <span role="img" aria-label={label} className="block">{body}</span>
        )}
      </td>
    );
  }

  const nonComparable = view.weeks.flat().some((d) => d.state === "priced" && !d.comparable);

  return (
    <section aria-labelledby="pc-h" className="rounded-panel border border-line bg-surface p-4 sm:p-5" data-testid="price-calendar">
      <h2 id="pc-h" className="text-title font-display text-ink">Price calendar</h2>
      <p className="mt-0.5 text-label text-muted">
        Lowest {ret ? "round-trip" : "one-way"} fare seen per departure day. Only prices a search returned.
      </p>

      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" onClick={() => setMonth(months[at - 1])} disabled={at <= 0} aria-label="Previous month" className="grid size-11 place-items-center rounded-full border border-line text-ink hover:border-line-strong hover:bg-raised disabled:opacity-35 disabled:hover:bg-transparent">
          <Chevron dir="left" />
        </button>
        <p className="text-body font-medium text-ink" aria-live="polite">{monthLabel.format(utc(view.month))}</p>
        <button type="button" onClick={() => setMonth(months[at + 1])} disabled={at < 0 || at >= months.length - 1} aria-label="Next month" className="grid size-11 place-items-center rounded-full border border-line text-ink hover:border-line-strong hover:bg-raised disabled:opacity-35 disabled:hover:bg-transparent">
          <Chevron dir="right" />
        </button>
      </div>

      <table className="mt-3 w-full table-fixed border-separate border-spacing-0 text-center">
        <caption className="sr-only">
          {monthLabel.format(utc(view.month))}: {checked ? `${checked} departure day${checked > 1 ? "s" : ""} with a fare seen` : "no fares seen this month"}
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map(([s, l]) => (
              <th key={l} scope="col" abbr={l} className="pb-1 text-label font-normal text-muted">{s}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.weeks.map((w, wi) => (
            <tr key={wi}>{w.map((d, di) => renderDay(d, wi * 7 + di))}</tr>
          ))}
        </tbody>
      </table>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-label text-muted" aria-label="Legend">
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-accent" />Your dates</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="font-bold text-accent-strong">$</span>Lowest comparable</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full border border-dashed border-muted" />Not checked</li>
        {nonComparable && <li className="flex items-center gap-1.5"><span aria-hidden="true">*</span>Different price scope or sources, not compared</li>}
      </ul>
    </section>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={dir === "left" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"} />
    </svg>
  );
}
