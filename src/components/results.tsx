"use client";

import { useMemo, useState } from "react";
import { refreshOffer, saveDeal } from "@/app/actions";
import { DATA_KIND_HEADING, groupComparable } from "@/lib/deals/compare";
import type { Deal, GroupSummary } from "@/lib/types";
import { ActionForm, Submit } from "./action-form";
import { AirlineCheck } from "./airline-check";
import { DealCard } from "./deal-card";
import { EmptyState, input } from "./ui";

type Sort = "price" | "duration" | "depart" | "notable";

export interface SignedDeal {
  deal: Deal;
  token: string;
}

function SaveControls({ token, groups }: { token: string; groups: GroupSummary[] }) {
  return (
    <ActionForm action={saveDeal} hidden={{ token }} className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`g-${token.slice(-8)}`}>
        Save to
      </label>
      <select id={`g-${token.slice(-8)}`} name="groupId" className={`${input} w-auto py-1.5`} defaultValue="">
        <option value="">My shortlist (private)</option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            Share to {g.name}
          </option>
        ))}
      </select>
      <Submit variant="secondary">Save</Submit>
    </ActionForm>
  );
}

export function Results({ items, groups, signedIn, loginHref }: { items: SignedDeal[]; groups: GroupSummary[]; signedIn: boolean; loginHref: string }) {
  const [sort, setSort] = useState<Sort>("price");
  const [maxStops, setMaxStops] = useState<number>(9);
  const [provider, setProvider] = useState("all");
  const [dest, setDest] = useState("all");

  const providers = useMemo(() => [...new Set(items.map((i) => i.deal.providerName))], [items]);
  const dests = useMemo(() => [...new Set(items.map((i) => i.deal.destination))].sort(), [items]);

  const shown = useMemo(() => {
    const list = items.filter(
      ({ deal: d }) => d.stops <= maxStops && (provider === "all" || d.providerName === provider) && (dest === "all" || d.destination === dest),
    );
    const key: Record<Sort, (d: Deal) => number> = {
      price: (d) => d.priceTotal,
      duration: (d) => d.durationMinutes ?? Infinity,
      depart: (d) => Date.parse(d.departDate),
      notable: (d) => -(d.notable?.percentBelow ?? -1),
    };
    // Prices are only ranked against the same currency and data kind.
    return groupComparable(list, (a, b) => {
      const x = key[sort](a), y = key[sort](b);
      return x === y ? 0 : x < y ? -1 : 1;
    });
  }, [items, sort, maxStops, provider, dest]);
  const shownCount = shown.reduce((n, g) => n + g.items.length, 0);

  return (
    <section aria-label="Results">
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-zinc-500">Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={`${input} w-auto py-1.5`}>
            <option value="price">Lowest price</option>
            <option value="duration">Shortest</option>
            <option value="depart">Earliest departure</option>
            <option value="notable">Most below similar</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-zinc-500">Stops</span>
          <select value={maxStops} onChange={(e) => setMaxStops(Number(e.target.value))} className={`${input} w-auto py-1.5`}>
            <option value={9}>Any</option>
            <option value={0}>Direct</option>
            <option value={1}>≤ 1</option>
          </select>
        </label>
        {dests.length > 1 && (
          <label className="flex items-center gap-2">
            <span className="text-zinc-500">To</span>
            <select value={dest} onChange={(e) => setDest(e.target.value)} className={`${input} w-auto py-1.5`}>
              <option value="all">All</option>
              {dests.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
        )}
        {providers.length > 1 && (
          <label className="flex items-center gap-2">
            <span className="text-zinc-500">Source</span>
            <select value={provider} onChange={(e) => setProvider(e.target.value)} className={`${input} w-auto py-1.5`}>
              <option value="all">All</option>
              {providers.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        )}
        <p className="ml-auto self-center text-zinc-500" aria-live="polite">
          {shownCount} of {items.length} fares
        </p>
      </div>

      {shownCount === 0 ? (
        <EmptyState title="No fares match these filters">Loosen the stop or destination filters above.</EmptyState>
      ) : (
        shown.map((group) => (
        <section key={group.key} aria-label={`${DATA_KIND_HEADING[group.dataKind]} in ${group.currency}`} className="mb-6">
        {shown.length > 1 && (
          <h2 className="mb-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
            {DATA_KIND_HEADING[group.dataKind]} · {group.currency} <span className="font-normal text-zinc-500">({group.items.length}, compared only with each other)</span>
          </h2>
        )}
        <ul className="grid gap-3 lg:grid-cols-2">
          {group.items.map(({ deal, token }) => (
            <li key={deal.id}>
              <DealCard
                deal={deal}
                aside={
                  deal.provider === "serpapi" && deal.dataKind === "live" ? (
                    <AirlineCheck key={token} token={token} currency={deal.currency} />
                  ) : (
                    deal.provider === "duffel" && (deal.dataKind === "live" || deal.dataKind === "test") && (
                      <ActionForm key={token} action={refreshOffer} hidden={{ token }}>
                        <Submit variant="secondary">{deal.dataKind === "test" ? "Check sandbox price" : "Recheck supplier price"}</Submit>
                      </ActionForm>
                    )
                  )
                }
                footer={
                  signedIn ? (
                    <SaveControls token={token} groups={groups} />
                  ) : (
                    <a href={loginHref} className="text-sm font-medium text-accent-strong hover:underline dark:text-orange-300">
                      Sign in to save or share this fare
                    </a>
                  )
                }
              />
            </li>
          ))}
        </ul>
        </section>
        ))
      )}
    </section>
  );
}
