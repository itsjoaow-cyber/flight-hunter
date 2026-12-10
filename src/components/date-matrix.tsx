"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { checkDateCells } from "@/app/actions";
import { DATA_KIND_HEADING, PRICE_COVERAGE_LABEL } from "@/lib/deals/compare";
import { DATE_CHECK_BATCH, bestSaving, cellKey, comparable, describeShift, matrixAxes, matrixCells, nights, presetFlex, prioritize, MAX_FLEX, type Cell, type Flex, type Observation } from "@/lib/deals/date-matrix";
import { formatMoney, timeAgo } from "@/lib/format";
import { btn, input } from "./ui";

const utc = (s: string) => new Date(`${s}T00:00:00Z`);
const dayLabel = (s: string) => utc(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const short = (n: number, c: string) => formatMoney(n, c).replace(/\.00$/, "");
const off = (n: number) => (n ? `${n > 0 ? "+" : "−"}${Math.abs(n)}` : "0");
type Mode = "both" | "depart" | "return" | "custom";

/**
 * Departure × return grid around an exact-date trip. Cells show only prices a search actually returned;
 * unchecked cells stay empty until the user spends a small, visible batch of searches on them.
 */
export function DateMatrix({ query, depart, ret, today, initialObs, initialFlex, autoCheck }: {
  query: string; depart: string; ret?: string; today: string; initialObs: Record<string, Observation>; initialFlex?: Flex; autoCheck?: boolean;
}) {
  const [open, setOpen] = useState(!!initialFlex);
  const f0 = initialFlex;
  const even = f0 && [f0.depLater, f0.retEarlier, f0.retLater].every((v) => v === f0.depEarlier) && [1, 2, 3, 5, 7].includes(f0.depEarlier);
  const [mode, setMode] = useState<Mode>(f0 && ret && !even ? "custom" : "both");
  const [days, setDays] = useState(even ? f0!.depEarlier : 3);
  const [custom, setCustom] = useState<Flex>(initialFlex ?? presetFlex(3, "both"));
  const flex = mode === "custom" ? custom : presetFlex(days, ret ? mode : "depart");
  const [obs, setObs] = useState(initialObs);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [last, setLast] = useState<string[]>([]);

  const original: Cell = { depart, ret, dOff: 0, rOff: 0 };
  const cells = matrixCells(depart, ret, flex, today);
  const { rows, cols } = matrixAxes(depart, ret, flex, today);
  // Failed or rejected cells leave the queue, so "Check more" always moves on instead of paying for the same dates again.
  const queue = prioritize(cells).filter((c) => !obs[cellKey(c)] && !failed.has(cellKey(c)));
  const checked = cells.filter((c) => obs[cellKey(c)]).length;
  const base = obs[cellKey(original)];
  const best = bestSaving(cells, obs, original);
  const lowest = Math.min(...cells.map((c) => obs[cellKey(c)]).filter((o) => comparable(o, base)).map((o) => o!.price));

  const check = () => {
    const batch = queue.slice(0, DATE_CHECK_BATCH);
    if (!batch.length) return;
    setError(null);
    setLast(batch.map(cellKey));
    start(async () => {
      try {
        const r = await checkDateCells(query, batch.map(({ depart, ret }) => ({ depart, ret })));
        setObs((o) => ({ ...o, ...r.obs }));
        setFailed((f) => new Set([...[...f].filter((k) => !r.obs[k]), ...r.failed]));
        if (r.error) setError(r.error);
      } catch {
        setError("Those dates could not be checked. Try again in a moment.");
      } finally {
        setLast([]);
      }
    });
  };
  // ?flex= on the search URL means the traveller asked for flexibility up front: spend one batch, then drop ?flex from the
  // address so a reload or back navigation never spends again (further batches are always an explicit click).
  const auto = useRef(autoCheck && checked <= 1);
  useEffect(() => {
    if (autoCheck) {
      const u = new URL(window.location.href);
      u.searchParams.delete("flex");
      window.history.replaceState(window.history.state, "", u);
    }
    if (auto.current) {
      auto.current = false;
      check();
    }
  });

  const href = (c: Cell) => {
    const p = new URLSearchParams(query);
    p.set("depart", c.depart);
    if (c.ret) p.set("return", c.ret);
    p.delete("flex");
    return `/search?${p}`;
  };

  // A plain render function, not a nested component: cells keep their DOM (and keyboard focus) across updates.
  function renderCell(c: Cell | undefined, key: string) {
    if (!c) return <td key={key} className="p-0.5"><span className="grid min-h-12 place-items-center rounded-lg text-xs text-muted/40" aria-label="Not a valid trip">·</span></td>;
    const k = cellKey(c);
    const o = obs[k];
    const isOrig = !c.dOff && !c.rOff;
    const label = `${dayLabel(c.depart)}${c.ret ? ` to ${dayLabel(c.ret)}, ${nights(c)} nights` : ""}`;
    let body: React.ReactNode;
    let cls = "border-dashed border-line text-muted";
    let aria: string;
    if (last.includes(k) && pending) {
      body = <span className="animate-pulse text-xs">…</span>;
      aria = `${label}: checking`;
    } else if (!o) {
      body = <span className="text-[11px]">{failed.has(k) ? "n/a" : "—"}</span>;
      aria = `${label}: ${failed.has(k) ? "could not be checked" : "not checked"}`;
    } else if (o.none) {
      body = <span className="text-[11px]">none</span>;
      cls = "border-line bg-soft text-muted";
      aria = `${label}: no flights found`;
    } else {
      const oCoverage = o.priceCoverage ?? "unknown";
      const baseCoverage = base && !base.none ? (base.priceCoverage ?? "unknown") : undefined;
      const diff = comparable(o, base) && !isOrig ? o.price - base!.price : null;
      const cheapest = comparable(o, base) && o.price === lowest;
      cls = diff == null ? "border-line bg-soft text-ink" : diff < 0 ? "border-success/40 bg-success/15 text-emerald-300" : diff > 0 ? "border-amber-500/30 bg-amber-500/10 text-amber-300" : "border-line bg-soft text-ink";
      if (cheapest) cls += " ring-2 ring-success";
      const otherKind = base && !base.none && o.dataKind !== base.dataKind;
      const otherCoverage = baseCoverage !== undefined && oCoverage !== baseCoverage;
      const scopeLabel = oCoverage === "all_in" ? "all-in" : oCoverage === "fare_only" ? "fare · bags may cost extra" : "scope unknown";
      body = (
        <>
          {otherKind && <span className="text-[9px] uppercase opacity-80">{o.dataKind}</span>}
          <span className="text-[9px] uppercase opacity-80">{scopeLabel}</span>
          <span className="text-xs font-bold">{short(o.price, o.currency)}</span>
          {diff != null && diff !== 0 && <span className="text-[10px] opacity-90">{diff < 0 ? "−" : "+"}{short(Math.abs(diff), o.currency)}</span>}
        </>
      );
      aria = `${label}: ${formatMoney(o.price, o.currency)}, ${PRICE_COVERAGE_LABEL[oCoverage]}${otherKind ? ` (${o.dataKind} price, not compared)` : ""}${otherCoverage ? " (different price coverage, not compared)" : ""}${oCoverage === "unknown" ? " (no savings comparison)" : ""}${diff ? `, ${short(Math.abs(diff), o.currency)} ${diff < 0 ? "cheaper" : "more"} than your dates` : ""}${cheapest ? ", cheapest comparable price checked" : ""}, seen ${timeAgo(o.observedAt)}`;
    }
    const inner = <span className={`grid min-h-12 min-w-16 place-items-center rounded-lg border px-1 leading-tight ${cls} ${isOrig ? "outline outline-2 outline-offset-1 outline-accent" : ""}`}>{body}</span>;
    return (
      <td key={key} className="p-0.5">
        {o && !o.none ? <Link prefetch={false} href={href(c)} rel="nofollow" aria-label={`${aria}. Show these flights`} className="block hover:brightness-125">{inner}</Link> : <span role="img" aria-label={aria}>{inner}</span>}
      </td>
    );
  }

  const byKey = new Map(cells.map((c) => [cellKey(c), c]));
  const kind = base && !base.none ? base.dataKind : undefined;
  const matrixCoverage = base && !base.none ? (base.priceCoverage ?? "unknown") : undefined;
  const comparableChecked = cells.filter((c) => {
    const o = obs[cellKey(c)];
    return (c.dOff !== 0 || c.rOff !== 0) && comparable(o, base);
  }).length;

  return (
    <section aria-labelledby="dm-h" className="rounded-2xl border border-line bg-surface text-sm" data-testid="date-matrix">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div>
          <h2 id="dm-h" className={`font-semibold ${open ? "" : "max-md:sr-only"}`}>Find cheaper dates</h2>
          {/* Phones keep this as a screen-reader hint while closed, so the first fare reaches the first screen (Figma 5:300). */}
          <p className={`text-xs text-muted ${open ? "" : "max-md:sr-only"}`}>{ret ? "Departure × return grid around your dates" : "Nearby departure dates"} · only prices a search returned</p>
        </div>
        <button
          type="button"
          className={btn.secondary}
          aria-expanded={open}
          aria-controls="dm-body"
          onClick={() => {
            if (!open && queue.length && checked <= 1) check();
            setOpen(!open);
          }}
        >
          {open ? "Hide" : "Find cheaper dates"}
        </button>
      </div>
      {open && (
        <div id="dm-body" className="grid gap-3 border-t border-line p-4">
          <div className="flex flex-wrap items-center gap-2">
            {ret && (
              <label className="flex items-center gap-2">
                <span className="sr-only">Which dates can move</span>
                <select value={mode} onChange={(e) => setMode(e.target.value as Mode)} className={`${input} w-auto min-h-11 py-2`}>
                  <option value="both">Both dates flexible</option>
                  <option value="depart">Flexible departure, fixed return</option>
                  <option value="return">Fixed departure, flexible return</option>
                  <option value="custom">Custom</option>
                </select>
              </label>
            )}
            {mode !== "custom" && (
              <label className="flex items-center gap-2">
                <span className="sr-only">Days either side</span>
                <select value={days} onChange={(e) => setDays(Number(e.target.value))} className={`${input} w-auto min-h-11 py-2`}>
                  {[1, 2, 3, 5, 7].map((d) => <option key={d} value={d}>± {d} day{d > 1 ? "s" : ""}</option>)}
                </select>
              </label>
            )}
            {mode === "custom" && ret && (
              <fieldset className="flex flex-wrap items-center gap-2">
                <legend className="sr-only">Custom flexibility in days</legend>
                {([["depEarlier", "Leave earlier"], ["depLater", "Leave later"], ["retEarlier", "Return earlier"], ["retLater", "Return later"]] as const).map(([k, l]) => (
                  <label key={k} className="flex items-center gap-1 text-xs text-muted">
                    {l}
                    <input type="number" min={0} max={MAX_FLEX} value={custom[k]} onChange={(e) => setCustom((f) => ({ ...f, [k]: Math.max(0, Math.min(MAX_FLEX, Number(e.target.value) || 0)) }))} className={`${input} w-16 min-h-11 py-2`} />
                  </label>
                ))}
              </fieldset>
            )}
          </div>

          {best ? (
            <p className="rounded-xl border border-success/40 bg-success/10 px-3 py-2" role="status">
              <strong>{describeShift(best.cell)}</strong> and save <strong>{formatMoney(best.amount, best.obs.currency)}</strong> ({best.percent}%) on comparable <strong>{PRICE_COVERAGE_LABEL[best.obs.priceCoverage ?? "unknown"].toLowerCase()}</strong> for your party
              {best.cell.ret && nights(best.cell) !== nights(original) ? `, a ${nights(best.cell)}-night trip instead of ${nights(original)}` : ""}.{" "}
              <Link prefetch={false} href={href(best.cell)} rel="nofollow" className="font-semibold text-accent-strong underline">Show these flights</Link>
              <span className="block text-xs text-muted">
                {best.obs.dataKind !== "live" && <strong>{DATA_KIND_HEADING[best.obs.dataKind]}, not live prices. </strong>}
                Seen {timeAgo(best.obs.observedAt)} in a search; prices change, so it is re-checked when you open it.
              </span>
            </p>
          ) : checked > 1 && base && !base.none ? (
            matrixCoverage === "unknown" ? (
              <p className="text-muted" role="status">Savings comparison unavailable because the checked price coverage is unknown.</p>
            ) : comparableChecked > 0 ? (
              <p className="text-muted" role="status">No cheaper dates among the {comparableChecked} comparable combinations checked so far.</p>
            ) : (
              <p className="text-muted" role="status">No comparable price checks are available yet.</p>
            )
          ) : null}

          <div className="-mx-4 overflow-x-auto px-4">
            <table className="border-separate border-spacing-0 text-center">
              <caption className="sr-only">Total price for your party by departure (rows) and return (columns) date</caption>
              {ret && (
                <thead>
                  <tr>
                    <th scope="col" className="sticky left-0 bg-surface p-1 text-left text-[11px] font-semibold text-muted">Leave ↓ · Return →</th>
                    {cols.map((c) => (
                      <th key={c.date} scope="col" className={`p-1 text-[11px] font-semibold ${c.off ? "text-muted" : "text-accent-strong"}`}>
                        {utc(c.date).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })}<br />{utc(c.date).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}<br /><span className="font-normal">{off(c.off)}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {ret ? (
                  rows.map((r) => (
                    <tr key={r.date}>
                      <th scope="row" className={`sticky left-0 bg-surface p-1 pr-2 text-left text-[11px] font-semibold ${r.off ? "text-muted" : "text-accent-strong"}`}>
                        {dayLabel(r.date)} <span className="font-normal">{off(r.off)}</span>
                      </th>
                      {cols.map((c) => renderCell(byKey.get(`${r.date}/${c.date}`), c.date))}
                    </tr>
                  ))
                ) : (
                  <>
                    <tr>{rows.map((r) => <th key={r.date} scope="col" className={`p-1 text-[11px] font-semibold ${r.off ? "text-muted" : "text-accent-strong"}`}>{dayLabel(r.date)}<br /><span className="font-normal">{off(r.off)}</span></th>)}</tr>
                    <tr>{rows.map((r) => renderCell(byKey.get(`${r.date}/`), r.date))}</tr>
                  </>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {queue.length > 0 && (
              <button type="button" onClick={check} disabled={pending} className={btn.primary}>
                {pending ? "Checking dates…" : `Check ${Math.min(DATE_CHECK_BATCH, queue.length)} more date${Math.min(DATE_CHECK_BATCH, queue.length) > 1 ? "s" : ""}`}
              </button>
            )}
            <p className="text-xs text-muted" aria-live="polite">
              {checked} of {cells.length} combinations checked{queue.length ? ` · each click uses up to ${Math.min(DATE_CHECK_BATCH, queue.length)} searches, closest dates first` : ""}
            </p>
          </div>
          {error && <p role="alert" className="text-amber-700 dark:text-amber-400">{error}</p>}
          <p className="text-xs text-muted">
            {kind ? `${DATA_KIND_HEADING[kind]}` : "Prices"}{matrixCoverage ? ` · ${PRICE_COVERAGE_LABEL[matrixCoverage]}` : ""}. Fare-only prices may exclude bags; unknown coverage does not confirm charges or bags and never receives a savings claim.
            Outlined: your dates. Green is cheaper and amber pricier than your dates; ringed is the cheapest comparable price checked.
            &ldquo;—&rdquo; not checked yet, &ldquo;n/a&rdquo; could not be checked, &ldquo;none&rdquo; no flights found, &ldquo;·&rdquo; return before departure. Prices are kept for up to 12 hours and labelled with their age; nothing is estimated.
          </p>
        </div>
      )}
    </section>
  );
}
