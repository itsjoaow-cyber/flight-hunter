import { PRICE_COVERAGE_LABEL } from "@/lib/deals/compare";
import { formatDate, formatMoney, timeAgo } from "@/lib/format";
import { summarizeHistory, trackingCoverage } from "@/lib/tracking";
import type { DataKind, PriceObservation } from "@/lib/types";
import { Badge } from "./ui";

const KIND_LABEL: Record<DataKind, { label: string; tone: "green" | "blue" | "amber" | "neutral" }> = {
  live: { label: "Live prices", tone: "green" },
  cached: { label: "Cached prices", tone: "blue" },
  test: { label: "Sandbox, not real prices", tone: "amber" },
  sample: { label: "Sample data, not real prices", tone: "amber" },
};

/** Oldest-to-newest line; a single point renders as a dot. */
function Sparkline({ values }: { values: number[] }) {
  const w = 96;
  const h = 28;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const pts = values.map((v, i) => [values.length > 1 ? (i / (values.length - 1)) * (w - 4) + 2 : w / 2, h - 3 - ((v - min) / span) * (h - 6)]);
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden className="shrink-0 text-accent">
      {pts.length > 1 && <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />}
      <circle cx={last[0]} cy={last[1]} r="2.5" fill="currentColor" />
    </svg>
  );
}

function Change({ change, real, currency }: { change: number | null; real: boolean; currency: string }) {
  if (change == null) return <span className="text-muted">First check</span>;
  const amount = formatMoney(Math.abs(change), currency);
  const text = change === 0 ? "No change since last check" : `${change < 0 ? "Down" : "Up"} ${amount} since last check`;
  // Sample and sandbox prices move by design; never present that as a real drop.
  if (!real) return <span className="text-muted">{text} (not a real price change)</span>;
  return <span className={change < 0 ? "font-medium text-emerald-700 dark:text-emerald-400" : change > 0 ? "text-amber-800 dark:text-amber-300" : "text-muted"}>{text}</span>;
}

export function PriceHistory({ observations }: { observations: PriceObservation[] }) {
  const h = summarizeHistory(observations);
  if (!h) return <p className="text-xs text-muted">No price history yet. Each check is recorded here.</p>;
  const kind = KIND_LABEL[h.latest.dataKind];
  const coverage = trackingCoverage(h.latest);
  const coverageTone = coverage === "all_in" ? "green" : coverage === "fare_only" ? "blue" : "amber";
  const recent = observations.slice(0, 8);
  return (
    <div className="grid gap-2 rounded-xl border border-line/70 bg-soft/40 p-3 text-xs">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Sparkline values={[...h.series].reverse().map((o) => o.priceTotal)} />
        <span>
          Latest <strong className="text-sm text-ink">{formatMoney(h.latest.priceTotal, h.latest.currency)}</strong>
        </span>
        {coverage !== "unknown" && (
          <span>
            Lowest seen <strong className="text-ink">{formatMoney(h.lowest, h.latest.currency)}</strong>
          </span>
        )}
        {coverage === "unknown" ? <span className="text-muted">No trend or savings claim without confirmed price coverage</span> : <Change change={h.change} real={h.real} currency={h.latest.currency} />}
        <Badge tone={kind.tone}>{kind.label}</Badge>
        <Badge tone={coverageTone}>{PRICE_COVERAGE_LABEL[coverage]}</Badge>
      </div>
      {h.series.length < observations.length && (
        <p className="text-muted">Trend and lowest use only {h.latest.currency} {kind.label.toLowerCase()} with {PRICE_COVERAGE_LABEL[coverage].toLowerCase()}; other checks are listed below but not compared.</p>
      )}
      <details>
        <summary className="cursor-pointer text-muted hover:text-ink">Last {recent.length} {recent.length === 1 ? "check" : "checks"}</summary>
        <ul className="mt-2 grid gap-1">
          {recent.map((o) => (
            <li key={o.id} className="flex flex-wrap justify-between gap-x-3" suppressHydrationWarning>
              <span className="text-muted">{timeAgo(o.observedAt)}</span>
              <span>
                {formatDate(o.departDate)}
                {o.returnDate ? ` – ${formatDate(o.returnDate)}` : ""} · {o.adults} {o.adults > 1 ? "adults" : "adult"}
              </span>
              <span className="font-medium">
                {formatMoney(o.priceTotal, o.currency)} <span className="font-normal text-muted">({o.dataKind} · {PRICE_COVERAGE_LABEL[trackingCoverage(o)].toLowerCase()})</span>
              </span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
