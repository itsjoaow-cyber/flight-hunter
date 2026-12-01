import Link from "next/link";
import { ProviderStatus } from "@/components/provider-status";
import { SearchForm } from "@/components/search-form";
import { Card } from "@/components/ui";
import { getSession } from "@/lib/auth/session";
import { providerStatus } from "@/lib/providers";
import { describeSearch, searchToParams } from "@/lib/search/schema";

const plus = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

const IDEAS = [
  { label: "NYC → Aruba, long weekend", q: { origin: "NYC", to: "AUA", dateMode: "flexible", from: plus(30), until: plus(90), tripMin: "3", tripMax: "4", adults: "2", currency: "USD" } },
  { label: "NYC → Lisbon, one week", q: { origin: "NYC", to: "LIS", dateMode: "flexible", from: plus(30), until: plus(120), tripMin: "6", tripMax: "8", adults: "1", currency: "USD" } },
  { label: "NYC → Reykjavík weekend", q: { origin: "NYC", to: "KEF", dateMode: "flexible", from: plus(30), until: plus(75), tripMin: "3", tripMax: "4", adults: "1", currency: "USD" } },
];
export default async function Home() {
  const session = await getSession();
  // Only claim airline-direct handoffs when the source that provides them is configured.
  const direct = providerStatus().some((p) => p.id === "serpapi" && p.configured);
  const [groups, searches] = session ? await Promise.all([session.store.listGroups(), session.store.listSearches()]) : [[], []];

  return (
    <div className="grid gap-10">
      <section className="grid gap-5 lg:grid-cols-[1fr_1.35fr] lg:items-start lg:gap-8">
        <div className="min-w-0 lg:pt-6">
          {direct && <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-strong">
            <span aria-hidden className="size-1.5 rounded-full bg-accent" /> Live prices · book direct with the airline
          </p>}
          <h1 className="mt-3 text-3xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
            Hunt the fares worth leaving for.
          </h1>
          <p className="mt-3 max-w-md text-muted sm:mt-4">
            {direct ? "Compare live prices for your whole party, see exactly where each number comes from, and continue to the airline with your flights already picked." : "Search flexible dates, see exactly where each price comes from, and shortlist the best ones with your travel crew."}
          </p>
          <ul className="chip-row -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" aria-label="Search ideas">
            {IDEAS.map((i) => (
              <li key={i.label} className="shrink-0">
                <Link href={`/search?${new URLSearchParams(i.q)}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-medium transition-colors hover:border-accent hover:text-accent-strong">
                  {i.label}
                </Link>
              </li>
            ))}
            <li className="shrink-0">
              <Link href="/public-deals" className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-accent-strong hover:underline">
                Browse the deal feed <span aria-hidden>→</span>
              </Link>
            </li>
          </ul>
        </div>
        <Card className="shadow-lg shadow-black/5 sm:p-6">
          <h2 className="sr-only">Search flights</h2>
          <SearchForm />
          <div className="mt-4 border-t border-line pt-3">
            <ProviderStatus />
          </div>
        </Card>
      </section>

      {session ? (
        <section className="grid gap-4 md:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Your groups</h2>
              <Link href="/groups" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
                Manage
              </Link>
            </div>
            {groups.length ? (
              <ul className="mt-3 divide-y divide-line">
                {groups.slice(0, 4).map((g) => (
                  <li key={g.id}>
                    <Link href={`/groups/${g.id}`} className="flex min-h-11 items-center justify-between py-2 hover:text-accent-strong">
                      <span className="font-medium">{g.name}</span>
                      <span className="text-xs text-muted">
                        {g.memberCount} members · {g.myRole}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">
                Create a group to shortlist and vote on trips together. <Link href="/groups" className="underline">Start one</Link>
              </p>
            )}
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Saved searches</h2>
              <Link href="/saved" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
                All saved
              </Link>
            </div>
            {searches.length ? (
              <ul className="mt-3 divide-y divide-line">
                {searches.slice(0, 4).map((s) => (
                  <li key={s.id}>
                    <Link href={`/search?${searchToParams(s.params)}`} className="block min-h-11 py-2 hover:text-accent-strong">
                      <span className="font-medium">{s.name}</span>
                      <span className="block truncate text-xs text-muted">{describeSearch(s.params)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">Run a search and hit “Save search” to re-run it in one tap.</p>
            )}
          </Card>
        </section>
      ) : (
        <section className="grid gap-4 sm:grid-cols-3">
          {[
            ...(direct ? [["Book with the airline", "Check a fare and continue to the airline's own checkout with your exact flights selected. No re-searching."]] : []),
            ["Honest prices", "Every fare shows its source, when it was checked, and whether it's live, cached or sample data. Price changes are flagged."],
            ["Plan together", "Private by default. Share searches and fares to a group, then vote."],
          ].map(([t, d]) => (
            <Card key={t}>
              <h2 className="font-semibold">{t}</h2>
              <p className="mt-1 text-sm text-muted">{d}</p>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
