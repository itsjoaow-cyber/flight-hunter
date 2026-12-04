import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { WeekendForm } from "@/components/weekends";
import { airports } from "@/lib/airports/server";
import { formatDate } from "@/lib/format";
import { CURRENCIES, MARKET_CODES } from "@/lib/types";
import { huntParams, planWeekends, type TripWindow, type WeekendPlan } from "@/lib/weekends";

export const metadata: Metadata = {
  title: "Weekend Hunter",
  description: "Upcoming U.S. federal-holiday long weekends and the next six weekends, with the exact dates and weekdays off they need. Open one to hunt anywhere from your airport.",
  robots: { index: false, follow: false },
};

const off = (w: TripWindow) =>
  w.weekdaysOff.length === 0 ? "No weekdays off" : `${w.weekdaysOff.length} weekday${w.weekdaysOff.length > 1 ? "s" : ""} off: ${w.weekdaysOff.map(formatDate).join(" & ")}`;

function PlanCard({ plan, hunt }: { plan: WeekendPlan; hunt?: (w: TripWindow) => string }) {
  const holiday = plan.kind === "holiday";
  return (
    <li className={`grid content-start gap-3 rounded-3xl border bg-surface p-4 sm:p-5 ${holiday ? "border-accent/40 shadow-lg shadow-accent/5" : "border-line"}`} data-testid="weekend-plan">
      <div>
        <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${holiday ? "text-accent-strong" : "text-muted"}`}>{holiday ? "Long weekend" : "Weekend"}</p>
        <h3 className="font-display text-xl font-bold italic tracking-tight">{holiday ? plan.title : `${formatDate(plan.anchor)} weekend`}</h3>
        {holiday && <p className="text-sm text-muted">{formatDate(plan.anchor)}{plan.observed ? " (observed)" : ""}</p>}
      </div>
      <ul className="grid gap-2">
        {plan.options.map((w) => (
          <li key={`${w.depart}/${w.return}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl border border-line bg-soft/40 px-3 py-2.5">
            <div className="min-w-0">
              <p className="font-semibold">{formatDate(w.depart)} – {formatDate(w.return)}</p>
              <p className="text-xs text-muted">{w.daysAway} days · {w.nights} night{w.nights > 1 ? "s" : ""} · <span className={w.weekdaysOff.length ? "" : "font-semibold text-success"}>{off(w)}</span></p>
            </div>
            {hunt && (
              <Link prefetch={false} rel="nofollow" href={hunt(w)} aria-label={`Hunt anywhere, ${formatDate(w.depart)} to ${formatDate(w.return)}`} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-accent/40 px-3.5 text-sm font-semibold text-accent-strong transition-colors hover:bg-accent-soft">
                <Icon name="globe" className="size-4" /> Hunt anywhere
              </Link>
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}

export default async function WeekendsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const code = (raw.origin ?? "").trim().toUpperCase();
  const known = /^[A-Z]{3}$/.test(code) && !!airports.get(code);
  const originError = code && !known ? "Choose your departure airport or city from the suggestions." : undefined;
  const adults = Math.min(9, Math.max(1, Math.floor(Number(raw.adults) || 1)));
  const currency = CURRENCIES.find((c) => c === raw.currency);
  const market = MARKET_CODES.find((m) => m === raw.market);
  const place = known ? airports.get(code) : undefined;
  const hunt = known ? (w: TripWindow) => `/search?${huntParams(code, w, { adults, currency, market })}` : undefined;

  const plans = planWeekends();
  const holidays = plans.filter((p) => p.kind === "holiday");
  const weekends = plans.filter((p) => p.kind === "weekend");

  return (
    <div className="grid gap-8">
      <section className="glass relative overflow-hidden rounded-3xl p-5 sm:p-8">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_0%,rgb(0_191_255/.25),transparent_60%)]" />
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-strong">Weekend Hunter</p>
        <h1 className="mt-1 font-display text-4xl font-bold italic tracking-tight sm:text-5xl">More trip, fewer days off.</h1>
        <p className="mt-1 max-w-2xl text-lg text-muted">Upcoming U.S. federal-holiday long weekends and the next six weekends, with the exact dates that stretch each one furthest. Pick one and hunt the cheapest destinations from your airport.</p>
        <div className="mt-5">
          <WeekendForm initial={{ origin: known ? code : raw.origin, adults: String(adults), currency, market, originError }} />
        </div>
        {place && <p className="mt-3 text-sm text-muted">Hunting from <strong className="text-ink">{place.kind === "metro" ? `${place.city} (all airports)` : place.name}</strong> · {adults > 1 ? `${adults} travellers` : "1 traveller"}</p>}
      </section>

      <section aria-labelledby="lw-h" className="grid gap-3">
        <div>
          <h2 id="lw-h" className="text-2xl font-bold">Long weekends</h2>
          <p className="text-sm text-muted">U.S. federal holidays in the next six months, with the observed day off when a holiday falls on a weekend.</p>
        </div>
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {holidays.map((p) => <PlanCard key={p.id} plan={p} hunt={hunt} />)}
        </ul>
      </section>

      <section aria-labelledby="ow-h" className="grid gap-3">
        <h2 id="ow-h" className="text-2xl font-bold">Upcoming weekends</h2>
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {weekends.map((p) => <PlanCard key={p.id} plan={p} hunt={hunt} />)}
        </ul>
      </section>

      <p className="text-xs text-muted">
        {hunt
          ? "No fares are shown here. Each Hunt anywhere runs one normal exact-date search for destinations from your airport; its prices are Google Flights Explore leads to check before booking. "
          : "Choose your airport above to hunt these dates. "}
        Weekdays off count every weekday you travel, including departure and return days, that is not a federal holiday; leaving after work or returning early may need less. Your employer&apos;s holidays may differ.
      </p>
    </div>
  );
}
