import type { Metadata } from "next";
import Link from "next/link";
import { checkAlert, deleteAlert, deleteDeal, deleteSearch } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { DealCard } from "@/components/deal-card";
import { Badge, Card, EmptyState, PageHeader, btn } from "@/components/ui";
import { requireSession } from "@/lib/auth/session";
import { formatMoney, timeAgo } from "@/lib/format";
import { describeSearch, searchToParams } from "@/lib/search/schema";

export const metadata: Metadata = { title: "Saved" };

export default async function SavedPage() {
  const { store } = await requireSession("/saved");
  const [searches, deals, alerts] = await Promise.all([store.listSearches(), store.listDeals(), store.listAlerts()]);

  return (
    <div className="grid gap-10">
      <PageHeader title="Saved" subtitle="Only you can see these. Share items to a group from search results." />

      <section aria-labelledby="sl">
        <h2 id="sl" className="mb-3 text-lg font-semibold">
          Shortlisted fares
        </h2>
        {deals.length ? (
          <ul className="grid gap-3 lg:grid-cols-2">
            {deals.map((d) => (
              <li key={d.id}>
                <DealCard
                  deal={d.deal}
                  href={`/deals/${d.id}`}
                  footer={
                    <ActionForm action={deleteDeal} hidden={{ id: d.id }} confirm="Remove this fare from your shortlist?">
                      <Submit variant="danger">Remove</Submit>
                    </ActionForm>
                  }
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No shortlisted fares yet" action={{ href: "/", label: "Find deals" }}>
            Save fares from search results to compare them later.
          </EmptyState>
        )}
      </section>

      <section aria-labelledby="ss">
        <h2 id="ss" className="mb-3 text-lg font-semibold">
          Saved searches
        </h2>
        {searches.length ? (
          <ul className="grid gap-2">
            {searches.map((s) => (
              <li key={s.id}>
                <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium">{s.name}</p>
                    <p className="truncate text-sm text-muted">{describeSearch(s.params)}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Link href={`/search?${searchToParams(s.params)}`} className={btn.secondary}>
                      Run again
                    </Link>
                    <ActionForm action={deleteSearch} hidden={{ id: s.id }} confirm="Delete this saved search?">
                      <Submit variant="danger">Delete</Submit>
                    </ActionForm>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No saved searches">Use “Save this search” on a results page.</EmptyState>
        )}
      </section>

      <section aria-labelledby="al">
        <h2 id="al" className="mb-1 text-lg font-semibold">
          Price alerts
        </h2>
        <p className="mb-3 text-sm text-muted">Checked when you tap “Check now”. Background checks and notifications aren&apos;t set up yet.</p>
        {alerts.length ? (
          <ul className="grid gap-2">
            {alerts.map((a) => (
              <li key={a.id}>
                <Card className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      Under {formatMoney(a.maxPrice, a.currency)}
                      {a.triggeredAt && <Badge tone="green">Target hit {timeAgo(a.triggeredAt)}</Badge>}
                    </p>
                    <p className="truncate text-sm text-muted">{describeSearch(a.params)}</p>
                    <p className="text-xs text-muted" suppressHydrationWarning>
                      {a.lastCheckedAt
                        ? `Last checked ${timeAgo(a.lastCheckedAt)}: ${a.lastPrice != null ? `lowest ${formatMoney(a.lastPrice, a.currency)}` : "no fares in this currency"}`
                        : "Not checked yet"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <ActionForm action={checkAlert} hidden={{ id: a.id }}>
                      <Submit variant="secondary">Check now</Submit>
                    </ActionForm>
                    <ActionForm action={deleteAlert} hidden={{ id: a.id }} confirm="Delete this price alert?">
                      <Submit variant="danger">Delete</Submit>
                    </ActionForm>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No alerts">Create one from a results page with a target price.</EmptyState>
        )}
      </section>
    </div>
  );
}
