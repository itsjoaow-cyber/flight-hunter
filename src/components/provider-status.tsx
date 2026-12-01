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
  return (
    <div className="rounded-2xl border border-zinc-200 p-4 text-sm dark:border-zinc-800" data-testid="search-coverage">
      <p className="font-semibold">Sources for this search</p>
      <ul className="mt-1 grid gap-0.5 text-zinc-600 dark:text-zinc-400">
        {coverage.map((c) => (
          <li key={c.id}>
            <span className="font-medium text-zinc-800 dark:text-zinc-200">{c.name}</span>
            {": "}
            {c.status === "searched" ? `searched, ${resultSummary(c.results)}` : `${c.status}${c.reason ? ` (${c.reason})` : ""}`}
          </li>
        ))}
      </ul>
      {live.map((c) => (
        <p key={c.id} className="mt-2 text-zinc-600 dark:text-zinc-400">
          Airlines on matching live {c.name} offers: {c.carriers.join(", ")}. Full airline coverage is unknown.
        </p>
      ))}
    </div>
  );
}

/** Friendly setup state: tells people exactly where results come from. */
export function ProviderStatus() {
  const status = providerStatus();
  const on = status.filter((p) => p.configured);
  if (!on.length)
    return (
      <Notice tone="warning">
        <strong>No flight-data provider is configured,</strong> so searches return clearly labelled <em>sample</em> fares. Add a Duffel or Travelpayouts key to get real
        prices. <Link href="/privacy#setup" className="underline">How to set it up</Link>
      </Notice>
    );
  return (
    <p className="text-xs text-zinc-500">
      Searching with {on.map((p) => `${p.name} (${p.kind === "live" ? "live offers" : "cached prices"})`).join(" and ")}.
    </p>
  );
}
