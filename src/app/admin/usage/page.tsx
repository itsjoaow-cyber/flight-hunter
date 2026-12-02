import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { getSession } from "@/lib/auth/session";
import { isDemoAuth } from "@/lib/env";
import { providerStatus } from "@/lib/providers";
import { budgetFor, usageLedger } from "@/lib/usage/ledger";
import { serpAccount } from "@/lib/usage/serpapi-account";

export const metadata: Metadata = { title: "Provider usage", robots: { index: false, follow: false } };

async function isAdmin(): Promise<boolean> {
  // Demo auth only means Supabase is not configured: allow it for a signed-in demo user in development. A production build
  // in demo mode (e.g. a local test server) needs an explicit opt-in, never a guess from the Host header.
  if (isDemoAuth()) return (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_ADMIN === "1") && Boolean(await getSession());
  const email = (await getSession())?.user.email?.toLowerCase();
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return Boolean(email && admins.includes(email));
}

const fmt = (n: number | undefined) => (n === undefined ? "–" : n.toLocaleString("en-US"));

function Meter({ used, limit }: { used: number; limit?: number }) {
  if (limit === undefined) return <p className="text-xs text-muted">No budget set</p>;
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  return (
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-soft" role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}>
      <div className={`h-full rounded-full ${pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-accent"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default async function UsagePage() {
  await connection();
  if (!(await isAdmin())) notFound();

  const ledger = usageLedger();
  let loadError = false;
  await ledger.load().catch(() => (loadError = true));
  const now = new Date();
  const summary = ledger.summary(now);
  const recent = ledger.recent(20);
  const account = await serpAccount();
  const sources = providerStatus().filter(source => source.configured);

  return (
    <div className="mx-auto grid max-w-5xl gap-6 text-sm">
      <PageHeader title="Provider usage" subtitle={`Outbound provider requests by UTC day and month (now ${now.toISOString().slice(0, 16).replace("T", " ")} UTC). Cache hits are not requests.`} />
      {loadError && <Notice tone="error">The usage ledger could not be read. Budgeted providers are paused until it can.</Notice>}
      {sources.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Search provider health for this server">
          {sources.map(({ id, name, health }) => (
            <li key={id}>
              <Badge tone={health.state === "closed" ? "neutral" : "amber"}>
                {name} · {health.state === "open" ? "Paused after errors" : health.state === "half-open" ? "Retry available" : "Circuit closed"}
              </Badge>
            </li>
          ))}
        </ul>
      )}

      {summary.length === 0 && <Notice>No provider requests recorded this month.</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        {summary.map((s) => {
          const b = budgetFor(s.provider);
          const left = (limit?: number, used = 0) => (limit === undefined ? undefined : Math.max(0, limit - used));
          return (
            <Card key={s.provider}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">{s.provider}</h2>
                {(left(b.daily, s.today) === 0 || left(b.monthly, s.month) === 0) && <Badge tone="red">Budget reached</Badge>}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted">Today</dt>
                  <dd className="text-xl font-semibold">{fmt(s.today)} <span className="text-sm font-normal text-muted">/ {fmt(b.daily)}</span></dd>
                  <Meter used={s.today} limit={b.daily} />
                  {b.daily !== undefined && <p className="mt-1 text-xs text-muted">{fmt(left(b.daily, s.today))} left</p>}
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted">This month</dt>
                  <dd className="text-xl font-semibold">{fmt(s.month)} <span className="text-sm font-normal text-muted">/ {fmt(b.monthly)}</span></dd>
                  <Meter used={s.month} limit={b.monthly} />
                  {b.monthly !== undefined && <p className="mt-1 text-xs text-muted">{fmt(left(b.monthly, s.month))} left</p>}
                </div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <Badge tone="green" title="Identical concurrent requests served by one provider call">{s.deduped} saved by dedupe</Badge>
                {s.blocked > 0 && <Badge tone="amber" title="Requests refused because a budget was reached">{s.blocked} blocked by budget</Badge>}
                {Object.entries(s.errors).map(([k, n]) => <Badge key={k} tone="red">{n} {k.replace("_", " ")}</Badge>)}
                {Object.entries(s.kinds).map(([k, n]) => <Badge key={k} tone="neutral">{k}: {n}</Badge>)}
              </div>
            </Card>
          );
        })}
      </div>

      {account && (
        <Card>
          <h2 className="text-base font-semibold">SerpApi account</h2>
          {"error" in account ? (
            <p className="mt-2 text-muted">{account.error}.</p>
          ) : (
            <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[["Plan", account.plan ?? "–"], ["Used this month", `${fmt(account.thisMonthUsage)} / ${fmt(account.searchesPerMonth)}`], ["Searches left", fmt(account.totalSearchesLeft ?? account.planSearchesLeft)], ["This hour", `${fmt(account.thisHourSearches)} / ${fmt(account.hourlyLimit)}`]].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs uppercase tracking-wide text-muted">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-3 text-xs text-muted">From SerpApi&apos;s account endpoint, refreshed at most every 10 minutes. It does not use a search.</p>
        </Card>
      )}

      <Card>
        <h2 className="text-base font-semibold">Last {recent.length} requests</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-muted">
              <tr><th className="py-1 pr-3 font-medium">Time (UTC)</th><th className="py-1 pr-3 font-medium">Kind</th><th className="py-1 pr-3 font-medium">Outcome</th><th className="py-1 font-medium">URL</th></tr>
            </thead>
            <tbody>
              {recent.map((e, i) => (
                <tr key={`${e.at}-${i}`} className="border-t border-line align-top">
                  <td className="whitespace-nowrap py-1.5 pr-3">{e.at.slice(5, 19).replace("T", " ")}</td>
                  <td className="whitespace-nowrap py-1.5 pr-3">{e.kind}</td>
                  <td className="whitespace-nowrap py-1.5 pr-3">
                    <Badge tone={e.outcome === "ok" ? "green" : e.outcome === "budget" ? "amber" : "red"}>{e.outcome}</Badge>
                    {e.deduped && <Badge tone="blue">shared</Badge>}
                  </td>
                  <td className="max-w-md truncate py-1.5 font-mono text-muted" title={e.url}>{e.url}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
