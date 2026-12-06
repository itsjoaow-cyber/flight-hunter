import Link from "next/link";
import { providerStatus, type SourceCoverage } from "@/lib/providers";
import type { DataKind } from "@/lib/types";
import { Notice } from "./ui";

const KIND_WORD: Record<DataKind, string> = { live: "live", cached: "cached", test: "sandbox", sample: "sample" };

function resultSummary(results: SourceCoverage["results"]): string {
  const kinds = (Object.keys(KIND_WORD) as DataKind[]).filter((k) => results[k]);
  const total = kinds.reduce((n, k) => n + results[k]!, 0);
  if (!total) return "no matching results";
  return `${kinds.map((k) => `${results[k]} ${KIND_WORD[k]}`).join(", ")} matching result${total === 1 ? "" : "s"}`;
}

/** Per-search source coverage: what was attempted, failed or skipped, and airlines named on live results. */
export function SearchCoverage({ coverage }: { coverage: SourceCoverage[] }) {
  if (!coverage.length) return null;
  const live = coverage.filter((c) => c.carriers.length);
  const searched = coverage.filter((c) => c.status === "searched").length;
  const carriers = [...new Set(live.flatMap((c) => c.carriers))];
  return (
    <details className="rounded-2xl border border-line bg-surface text-sm" data-testid="search-coverage">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-4 py-2">
        <span>
          <span className="font-semibold">Coverage</span>
          <span className="text-muted">
            {" "}· {searched} of {coverage.length} source{coverage.length > 1 ? "s" : ""} searched
            {carriers.length ? ` · ${carriers.length} airline${carriers.length > 1 ? "s" : ""} in live results` : ""}
          </span>
        </span>
        <span aria-hidden className="text-muted">▾</span>
      </summary>
      <div className="border-t border-line px-4 py-3">
        <ul className="grid gap-0.5 text-muted">
          {coverage.map((c) => (
            <li key={c.id}>
              <span className="font-medium text-ink">{c.name}</span>
              {": "}
              {c.status === "searched" ? `searched, ${resultSummary(c.results)}${c.unverifiedPrices ? ` · ${c.unverifiedPrices} price lead${c.unverifiedPrices === 1 ? "" : "s"} not confirmed as current` : ""}` : `${c.status}${c.reason ? ` (${c.reason})` : ""}`}
            </li>
          ))}
        </ul>
        {live.map((c) => (
          <p key={c.id} className="mt-2 text-muted">
            Airlines on matching live {c.name} offers: {c.carriers.join(", ")}. Full airline coverage is unknown.
          </p>
        ))}
      </div>
    </details>
  );
}

/** Friendly setup state: tells people exactly where results come from. */
export function ProviderStatus() {
  const status = providerStatus();
  const on = status.filter((p) => p.configured);
  if (!on.length)
    return (
      <Notice tone="warning">
        <strong>Showing sample fares, not real prices.</strong> No flight-data source is connected yet. <Link href="/privacy#setup" className="relative underline after:absolute after:-inset-x-2 after:-inset-y-3.5 after:content-['']">Connect one</Link>
      </Notice>
    );
  return (
    <p className="flex items-center gap-2 text-xs text-muted">
      <span aria-hidden className="size-2 rounded-full bg-emerald-500" />
      Searching {on.map((p) => `${p.name} (${p.kind === "live" ? "live prices" : "cached prices"})`).join(" and ")}
    </p>
  );
}
