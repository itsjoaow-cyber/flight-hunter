"use client";

import { useEffect, useState } from "react";
import { formatMoney } from "@/lib/format";

export interface FareSummary {
  /** Matches the `data-fare-id` on the fare's list item. */
  id: string;
  title: string;
  /** Exact amount, never rounded or recomputed. */
  price: number;
  currency: string;
  /** Honest plain-words description of what the price is (from `priceLabel`). */
  priceLabel: string;
  /** Short honest data label ("Sample data", "Live offer", ...). */
  kindLabel: string;
  /** Party size, so a party total is never read as per-person. */
  travellers: number;
  /** Names the card's own check control (it can spend one supplier request). */
  actionLabel: string;
  /** True for a price shown as an approximation. */
  approx: boolean;
}

const ACTION_SELECTOR = "[data-fare-cta]";

/**
 * Concept C persistent fare summary for phones: floats above the bottom tab bar and follows the fare card the reader
 * is looking at. Its action presses that card's own existing check control; it never builds a booking link itself, so
 * the airline-direct handoff and its honest labels stay exactly where they are. Hidden from 768px up.
 */
export function FareSummaryBar({ fares }: { fares: FareSummary[] }) {
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [actionable, setActionable] = useState(false);
  const ids = fares.map((f) => f.id).join("|");

  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-fare-id]"));
    if (!els.length || typeof IntersectionObserver === "undefined") return;
    const visible = new Set<string>();
    // Of the cards in the band, the active one is the one under the reading line (40% down), else the nearest.
    const pick = () => {
      const line = window.innerHeight * 0.4;
      let best: { id: string; d: number } | null = null;
      for (const el of els) {
        if (!visible.has(el.dataset.fareId!)) continue;
        const r = el.getBoundingClientRect();
        const d = line >= r.top && line <= r.bottom ? 0 : Math.min(Math.abs(r.top - line), Math.abs(r.bottom - line));
        if (!best || d < best.d) best = { id: el.dataset.fareId!, d };
      }
      setCurrentId(best?.id ?? null);
    };
    // A band across the upper-middle of the viewport: the card there is the one being read.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.fareId!;
          if (e.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        pick();
      },
      { rootMargin: "-25% 0px -45% 0px" },
    );
    els.forEach((e) => io.observe(e));
    window.addEventListener("scroll", pick, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", pick);
    };
  }, [ids]);

  const fare = fares.find((f) => f.id === currentId);

  // Re-read whether the card currently has an action (its check panel changes as the quote loads or expires).
  useEffect(() => {
    if (!currentId) return;
    const card = document.querySelector(`[data-fare-id="${CSS.escape(currentId)}"]`);
    const read = () => setActionable(Boolean(card?.querySelector(ACTION_SELECTOR)));
    read();
    if (!card) return;
    const mo = new MutationObserver(read);
    mo.observe(card, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [currentId]);

  if (!fare) return null;

  const press = () => {
    const card = document.querySelector(`[data-fare-id="${CSS.escape(fare.id)}"]`);
    const control = card?.querySelector<HTMLButtonElement>(ACTION_SELECTOR);
    if (!control) return;
    control.scrollIntoView({ block: "center", behavior: "smooth" });
    control.focus({ preventScroll: true });
    control.click();
  };

  return (
    <div
      data-testid="fare-summary-bar"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 px-3 md:hidden"
    >
      <div className="pointer-events-auto mx-auto flex max-w-md items-center gap-3 rounded-3xl border border-line-strong bg-cta p-2 pl-4 text-on-cta shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium opacity-80">{fare.title}</p>
          <p className="text-lg font-bold leading-6">
            {fare.approx && <span aria-hidden>≈</span>}
            {formatMoney(fare.price, fare.currency)}
          </p>
          {/* The honest price label is never truncated. */}
          <p className="text-xs font-medium leading-4 opacity-80">
            {fare.priceLabel} · {fare.travellers} {fare.travellers > 1 ? "travellers" : "traveller"}
          </p>
        </div>
        {/* The provenance label always stays visible; an unverified or stale fare keeps its warning next to the action. */}
        <div className="flex max-w-[48%] shrink-0 flex-col items-end gap-1">
          <span data-testid="fare-summary-kind" className="rounded-full bg-on-cta/10 px-3 py-1 text-center text-xs font-semibold leading-4">{fare.kindLabel}</span>
          {actionable && (
            <button type="button" onClick={press} aria-label={`${fare.actionLabel}: ${fare.title}`} className="inline-flex min-h-11 items-center justify-center rounded-full bg-accent px-4 py-1 text-center text-sm font-bold leading-4 text-on-accent">
              {fare.actionLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
