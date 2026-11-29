import { reactToDeal } from "@/app/actions";
import type { SavedDeal } from "@/lib/types";
import { ActionForm } from "./action-form";

/** Up/down vote for a group-shared fare. Clicking your current vote clears it. */
export function Reactions({ deal }: { deal: SavedDeal }) {
  const opt = (value: 1 | -1, icon: string, label: string) => {
    const active = deal.myReaction === value;
    return (
      <ActionForm action={reactToDeal} hidden={{ id: deal.id, value: active ? "0" : String(value) }}>
        <button
          aria-pressed={active}
          aria-label={active ? `Remove ${label}` : label}
          className={`inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border text-base ${active ? "border-accent bg-accent-soft dark:bg-orange-950" : "border-zinc-300 dark:border-zinc-700"}`}
        >
          {icon}
        </button>
      </ActionForm>
    );
  };
  return (
    <div className="flex items-center gap-2">
      {opt(1, "👍", "Vote up")}
      <span className="min-w-8 text-center text-sm font-semibold tabular-nums" aria-label={`Score ${deal.score ?? 0}`}>
        {(deal.score ?? 0) > 0 ? `+${deal.score}` : (deal.score ?? 0)}
      </span>
      {opt(-1, "👎", "Vote down")}
    </div>
  );
}
