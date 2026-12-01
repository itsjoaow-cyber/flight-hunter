import Link from "next/link";
import { ProviderStatus } from "@/components/provider-status";
import { SearchForm } from "@/components/search-form";
import { Card } from "@/components/ui";
import { getSession } from "@/lib/auth/session";
import { describeSearch, searchToParams } from "@/lib/search/schema";

const plus = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

const IDEAS = [
  { label: "Anywhere from Lisbon next month", q: { origin: "LIS", to: "ANY", dateMode: "flexible", from: plus(14), until: plus(45), tripMin: "3", tripMax: "6" } },
  { label: "London → sun, one week", q: { origin: "LON", to: "RAK,ATH,FAO", dateMode: "flexible", from: plus(21), until: plus(60), tripMin: "6", tripMax: "8" } },
  { label: "NYC weekend in Iceland", q: { origin: "JFK", to: "KEF", dateMode: "flexible", from: plus(30), until: plus(75), tripMin: "3", tripMax: "4" } },
];

export default async function Home() {
  const session = await getSession();
  const [groups, searches] = session ? await Promise.all([session.store.listGroups(), session.store.listSearches()]) : [[], []];

  return (
    <div className="grid gap-10">
      <section className="grid gap-6 lg:grid-cols-[1fr_1.3fr] lg:items-start">
        <div className="pt-2">

          <h1 className="mt-2 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Hunt the fares
            <br />
            worth leaving for.
          </h1>
          <p className="mt-4 max-w-md text-zinc-600 dark:text-zinc-400">
            Search flexible dates or anywhere, see exactly how fresh each price is, and shortlist the best ones with your travel crew.
          </p>
          <ul className="mt-6 flex flex-wrap gap-2">
            <li><Link href="/public-deals" className="inline-flex min-h-10 items-center rounded-full border px-3 py-1.5 text-sm font-medium hover:underline">Public flight deals</Link></li>
            {IDEAS.map((i) => (
              <li key={i.label}>
                <Link href={`/search?${new URLSearchParams(i.q)}`} className="inline-flex min-h-10 items-center rounded-full border border-zinc-300 px-3 py-1.5 text-sm hover:border-accent hover:text-accent-strong dark:border-zinc-700">
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <Card className="sm:p-6">
          <SearchForm />
          <div className="mt-4">
            <ProviderStatus />
          </div>
        </Card>
      </section>

      {session ? (
        <section className="grid gap-4 md:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Your groups</h2>
              <Link href="/groups" className="text-sm text-accent-strong hover:underline dark:text-orange-300">
                Manage
              </Link>
            </div>
            {groups.length ? (
              <ul className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                {groups.slice(0, 4).map((g) => (
                  <li key={g.id}>
                    <Link href={`/groups/${g.id}`} className="flex min-h-11 items-center justify-between py-2 hover:text-accent-strong">
                      <span className="font-medium">{g.name}</span>
                      <span className="text-xs text-zinc-500">
                        {g.memberCount} members · {g.myRole}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                Create a group to shortlist and vote on trips together. <Link href="/groups" className="underline">Start one</Link>
              </p>
            )}
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Saved searches</h2>
              <Link href="/saved" className="text-sm text-accent-strong hover:underline dark:text-orange-300">
                All saved
              </Link>
            </div>
            {searches.length ? (
              <ul className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                {searches.slice(0, 4).map((s) => (
                  <li key={s.id}>
                    <Link href={`/search?${searchToParams(s.params)}`} className="block min-h-11 py-2 hover:text-accent-strong">
                      <span className="font-medium">{s.name}</span>
                      <span className="block truncate text-xs text-zinc-500">{describeSearch(s.params)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Run a search and hit “Save search” to re-run it in one tap.</p>
            )}
          </Card>
        </section>
      ) : (
        <section className="grid gap-4 sm:grid-cols-3">
          {[
            ["Honest prices", "Every fare shows its source, when it was fetched, and whether it's live, cached or sample data."],
            ["Deals with receipts", "We only call a fare notable when there's enough comparable data to back it up."],
            ["Plan together", "Private by default. Share searches and fares to a group, then vote."],
          ].map(([t, d]) => (
            <Card key={t}>
              <h2 className="font-semibold">{t}</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{d}</p>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
