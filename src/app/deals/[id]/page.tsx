import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteDeal } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { BookingLink, DataKindBadge, Freshness, returnLeg } from "@/components/deal-card";
import { Reactions } from "@/components/reactions";
import { Card, Notice } from "@/components/ui";
import { requireSession } from "@/lib/auth/session";
import { formatDate, formatDuration, formatMoney } from "@/lib/format";
import { can } from "@/lib/store/policy";

export const metadata: Metadata = { title: "Fare details" };

const KIND_EXPLAINER = {
  live: "A bookable offer returned by the supplier at the time shown. Airline offers usually expire within minutes to hours, so the price may have changed.",
  test: "This came from the provider's sandbox. Schedules and prices are not real and cannot be booked.",
  cached: "A price observed earlier by the provider, not a live quote. Click through to see today's live price.",
  sample: "Generated sample data for demo mode. It is not a real fare.",
};

export default async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store, user } = await requireSession(`/deals/${id}`);
  const saved = await store.getDeal(id);
  if (!saved) notFound();
  const d = saved.deal;
  const group = saved.groupId ? await store.getGroup(saved.groupId) : null;
  const duration = formatDuration(d.durationMinutes);

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <Link href={group ? `/groups/${group.id}` : "/saved"} className="text-sm text-zinc-500 hover:underline">
        ← Back to {group ? group.name : "Saved"}
      </Link>
      <Card className="sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              {d.origin} {d.returnDate ? "⇄" : "→"} {d.destination}
            </h1>
            <p className="mt-1 text-zinc-600 dark:text-zinc-400">
              {formatDate(d.departDate)}
              {d.returnDate ? ` – ${formatDate(d.returnDate)}` : " · one-way"}
            </p>
            {returnLeg(d) && <p className="text-sm font-medium text-amber-700 dark:text-amber-400">{returnLeg(d)}</p>}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <DataKindBadge deal={d} />
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-4xl font-bold tabular-nums">
              {d.priceIsEstimate && "≈"}
              {formatMoney(d.priceTotal, d.currency)}
            </p>
            <p className="text-sm text-zinc-500">
              {d.priceIsEstimate ? "estimated total (per-adult price × travellers)" : "total"} for {d.adults} · {d.cabin.replace("_", " ")}
            </p>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-zinc-100 pt-6 text-sm sm:grid-cols-4 dark:border-zinc-800">
          <div>
            <dt className="text-zinc-500">Stops</dt>
            <dd className="font-medium">{d.stops === 0 ? "Direct" : d.stops}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Duration</dt>
            <dd className="font-medium">{duration ?? "Not provided"}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Airline</dt>
            <dd className="font-medium">{d.carrier ?? "Not provided"}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Source</dt>
            <dd className="font-medium">{d.providerName}</dd>
          </div>
        </dl>

        <section className="mt-6 grid gap-3">
          <h2 className="font-semibold">Why this fare?</h2>
          {d.notable ? (
            <p className="text-sm">
              At the time it was found, this fare was <strong>{d.notable.percentBelow}% below the median</strong> ({formatMoney(d.notable.baselineMedian, d.currency)}) of{" "}
              {d.notable.basis}. That&apos;s a comparison within one search, not a historical low.
            </p>
          ) : (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              There wasn&apos;t enough comparable data in the search to judge whether this price is unusually good, so we make no savings claim.
            </p>
          )}
          <Notice tone={d.dataKind === "live" ? "info" : "warning"}>{KIND_EXPLAINER[d.dataKind]}</Notice>
        </section>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-6 dark:border-zinc-800">
          <p className="text-xs text-zinc-500">
            <Freshness deal={d} />. Saved {saved.groupId ? `to ${group?.name ?? "a group"} by ${saved.ownerName ?? "a member"}` : "privately"}.
          </p>
          <div className="flex items-center gap-2">
            {saved.groupId && <Reactions deal={saved} />}
            <BookingLink deal={d} />
          </div>
        </div>
        <p className="mt-3 text-xs text-zinc-500">Flight Hunter doesn&apos;t sell tickets. The link opens an external site where the final price and availability are confirmed.</p>
        {saved.note && <p className="mt-4 rounded-xl bg-zinc-100 p-3 text-sm dark:bg-zinc-800">“{saved.note}”</p>}
        {can.deleteItem(saved, user.id, group?.myRole) && (
          <ActionForm action={deleteDeal} hidden={{ id: saved.id, redirect: "1" }} confirm="Remove this saved fare?" className="mt-4">
            <Submit variant="danger">Remove</Submit>
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
