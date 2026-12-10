import Link from "next/link";
import { formatDuration, formatMoney } from "@/lib/format";
import type { SavedDeal } from "@/lib/types";
import { DataKindBadge, Freshness, priceLabel, stopsLabel } from "./deal-card";
import { PLANE_PATH } from "./logo";

/**
 * Concept C home panel foot (Figma 2:2, under the search CTA): the newest fare the signed-in traveller shortlisted.
 *
 * The frame calls this block "Tracked fares". A shortlisted fare is a snapshot that nothing re-prices in the
 * background, so the block uses the app's own word, "Shortlisted fares", and keeps the fare's own data-kind badge,
 * price wording and freshness. Signed out, or with nothing shortlisted, it is an empty state; it never shows a
 * made-up fare. Rendered from `xl` only.
 */
export interface HomeShortlistItem {
  saved: SavedDeal;
  fromCity: string;
  toCity: string;
}

const cabinName = (c: string) => c.replace(/_/g, " ").replace(/^./, (s) => s.toUpperCase());

export function HomeShortlist({ signedIn, item }: { signedIn: boolean; item: HomeShortlistItem | null }) {
  return (
    <section aria-labelledby="home-shortlist-title" className="mt-5 grid gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="home-shortlist-title" className="text-title">
          Shortlisted fares
        </h3>
        {signedIn && (
          <Link href="/saved#sl" className="text-label text-muted hover:text-accent-strong">
            View all
          </Link>
        )}
      </div>
      {item ? (
        <ShortlistCard item={item} />
      ) : (
        <p className="rounded-2xl border border-dashed border-line-strong bg-raised/30 px-5 py-4 text-label text-muted">
          {signedIn ? (
            <>Save a fare from your search results and the newest one shows here.</>
          ) : (
            <>
              <Link href="/login" className="font-semibold text-accent-strong hover:underline">
                Sign in
              </Link>{" "}
              to shortlist fares and keep the newest one here.
            </>
          )}
        </p>
      )}
    </section>
  );
}

function ShortlistCard({ item: { saved, fromCity, toCity } }: { item: HomeShortlistItem }) {
  const { deal } = saved;
  const code = deal.flightNumbers?.[0]?.split(" ")[0] ?? deal.carrier?.slice(0, 2).toUpperCase();
  const duration = formatDuration(deal.durationMinutes);
  return (
    <Link
      href={`/deals/${saved.id}`}
      className="grid gap-3 rounded-2xl border border-line bg-raised/40 px-5 pb-4 pt-5 transition-colors hover:border-accent"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          {code && (
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-soft font-display text-xs font-bold italic text-accent-strong ring-1 ring-line">
              {code}
            </span>
          )}
          <span className="truncate text-body font-medium">{deal.carrier ?? deal.providerName}</span>
        </span>
        {deal.flightNumbers?.[0] && <span className="shrink-0 text-label text-muted">{deal.flightNumbers[0]}</span>}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
        <div className="min-w-0">
          <p className="truncate text-label text-muted">{fromCity}</p>
          <p className="text-[1.75rem] font-bold leading-tight tracking-[-0.02em]">{deal.origin}</p>
          {deal.departTime && <p className="text-label">{deal.departTime}</p>}
        </div>
        <div className="grid justify-items-center pb-1 text-center text-xs text-muted">
          <svg aria-hidden viewBox="0 0 24 24" className="mb-1 size-5 fill-accent">
            <path d={PLANE_PATH} />
          </svg>
          <span className="whitespace-nowrap">
            {duration ? `${duration} · ` : ""}
            {stopsLabel(deal.stops)}
          </span>
        </div>
        <div className="min-w-0 text-right">
          <p className="truncate text-label text-muted">{toCity}</p>
          <p className="text-[1.75rem] font-bold leading-tight tracking-[-0.02em]">{deal.destination}</p>
          {deal.arriveTime && (
            <p className="text-label">
              {deal.arriveTime}
              {deal.arriveDayOffset ? ` +${deal.arriveDayOffset}` : ""}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-line-strong pt-3">
        <span className="text-label text-muted">
          {cabinName(deal.cabin)} · {deal.adults} traveller{deal.adults === 1 ? "" : "s"}
        </span>
        <span className="flex items-center gap-2">
          <DataKindBadge deal={deal} short />
          <span className="text-title font-semibold">{formatMoney(deal.priceTotal, deal.currency)}</span>
        </span>
      </div>
      <p className="-mt-1 text-xs text-muted">
        {priceLabel(deal)}, as shortlisted · <Freshness deal={deal} />
      </p>
    </Link>
  );
}
