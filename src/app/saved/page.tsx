import type { Metadata } from "next";
import Link from "next/link";
import { checkAlert, checkAllAlerts, checkSearch, deleteAlert, deleteDeal, deleteSearch, markNotificationsRead } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { DealCard } from "@/components/deal-card";
import { PriceHistory } from "@/components/price-history";
import { Badge, Card, EmptyState, PageHeader, btn } from "@/components/ui";
import { requireSession } from "@/lib/auth/session";
import { PRICE_COVERAGE_LABEL } from "@/lib/deals/compare";
import { formatMoney, timeAgo } from "@/lib/format";
import { describeSearch, searchToParams } from "@/lib/search/schema";
import { MAX_CHECKS_PER_CLICK, isRealKind, trackingCoverage } from "@/lib/tracking";

export const metadata: Metadata = { title: "Saved" };

export default async function SavedPage() {
  const { store } = await requireSession("/saved");
  const [searches, deals, alerts, notifications] = await Promise.all([store.listSearches(), store.listDeals(), store.listAlerts(), store.listNotifications()]);
  const history = new Map(
    await Promise.all([...searches, ...alerts].map(async (t) => [t.id, await store.listObservations(t.id)] as const)),
  );
  const unread = notifications.filter((n) => !n.readAt);
  const alertById = new Map(alerts.map((a) => [a.id, a]));

  return (
    <div className="grid gap-10">
      <PageHeader title="Saved" subtitle="Only you can see these. Share items to a group from search results." />

      {unread.length > 0 && (
        <section aria-labelledby="nt">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="nt" className="text-lg font-semibold">
              Notifications <Badge tone="accent">{unread.length} new</Badge>
            </h2>
            {unread.length > 1 && (
              <ActionForm action={markNotificationsRead}>
                <Submit variant="ghost">Mark all read</Submit>
              </ActionForm>
            )}
          </div>
          <ul className="grid gap-2">
            {unread.map((n) => {
              const a = alertById.get(n.alertId);
              const coverage = trackingCoverage(n);
              return (
                <li key={n.id}>
                  <Card className="flex flex-col gap-2 border-accent/40 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {coverage === "unknown"
                          ? `${formatMoney(n.priceTotal, n.currency)} recorded · price coverage unconfirmed`
                          : `${formatMoney(n.priceTotal, n.currency)} ${PRICE_COVERAGE_LABEL[coverage].toLowerCase()} found${a ? `, under your ${formatMoney(a.maxPrice, a.currency)} target` : ""}`}
                        <Badge tone={coverage === "all_in" ? "green" : coverage === "fare_only" ? "blue" : "amber"}>{PRICE_COVERAGE_LABEL[coverage]}</Badge>\n                        {!isRealKind(n.dataKind) && <Badge tone="amber">{n.dataKind === "sample" ? "Sample data, not a real fare" : "Sandbox, not a real fare"}</Badge>}
                      </p>
                      <p className="truncate text-sm text-muted" suppressHydrationWarning>
                        {a ? describeSearch(a.params) : "Price alert"} · {timeAgo(n.createdAt)}
                      </p>
                    </div>
                    <ActionForm action={markNotificationsRead} hidden={{ id: n.id }}>
                      <Submit variant="secondary">Mark read</Submit>
                    </ActionForm>
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>
      )}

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
                <Card className="grid gap-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium">{s.name}</p>
                    <p className="truncate text-sm text-muted">{describeSearch(s.params)}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <ActionForm action={checkSearch} hidden={{ id: s.id }}>
                      <Submit variant="secondary">Check now</Submit>
                    </ActionForm>
                    <Link prefetch={false} href={`/search?${searchToParams(s.params)}`} className={btn.secondary}>
                      Run again
                    </Link>
                    <ActionForm action={deleteSearch} hidden={{ id: s.id }} confirm="Delete this saved search and its price history?">
                      <Submit variant="danger">Delete</Submit>
                    </ActionForm>
                  </div>
                  </div>
                  <PriceHistory observations={history.get(s.id) ?? []} />
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No saved searches">Use “Save this search” on a results page.</EmptyState>
        )}
      </section>

      <section aria-labelledby="al">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 id="al" className="mb-1 text-lg font-semibold">
              Price alerts
            </h2>
            <p className="text-sm text-muted">
              Checked when you tap “Check now” or “Check all”. A fare at or below your target, and lower than the last one we told you about, shows up as a notification here.
              There are no background checks or email alerts.
            </p>
          </div>
          {alerts.length > 0 && (
            <ActionForm action={checkAllAlerts} className="shrink-0 sm:max-w-64 sm:text-right">
              <Submit variant="secondary">Check all alerts</Submit>
              <p className="mt-1 text-xs text-muted">Up to {MAX_CHECKS_PER_CLICK} per tap; alerts checked in the last 6 hours are skipped to save the flight data quota.</p>
            </ActionForm>
          )}
        </div>
        {alerts.length ? (
          <ul className="grid gap-2">
            {alerts.map((a) => (
              <li key={a.id}>
                <Card className="grid gap-3">
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      Under {formatMoney(a.maxPrice, a.currency)}
                      {a.triggeredAt && a.lastPriceCoverage && a.lastPriceCoverage !== "unknown" && <Badge tone="green">Target hit {timeAgo(a.triggeredAt)}</Badge>}
                    </p>
                    <p className="truncate text-sm text-muted">{describeSearch(a.params)}</p>
                    <p className="text-xs text-muted" suppressHydrationWarning>
                      {a.lastCheckedAt
                        ? `Last checked ${timeAgo(a.lastCheckedAt)}: ${a.lastPrice != null ? `lowest ${PRICE_COVERAGE_LABEL[a.lastPriceCoverage ?? "unknown"].toLowerCase()} ${formatMoney(a.lastPrice, a.currency)}` : "no fares in this currency"}`
                        : "Not checked yet"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <ActionForm action={checkAlert} hidden={{ id: a.id }}>
                      <Submit variant="secondary">Check now</Submit>
                    </ActionForm>
                    <ActionForm action={deleteAlert} hidden={{ id: a.id }} confirm="Delete this price alert and its price history?">
                      <Submit variant="danger">Delete</Submit>
                    </ActionForm>
                  </div>
                  </div>
                  <PriceHistory observations={history.get(a.id) ?? []} />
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
