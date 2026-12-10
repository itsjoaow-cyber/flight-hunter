import { EmptyState } from "./ui";

// Paused: the previous feed came from a publisher that grants no licence to
// republish it (docs/decisions.md, 2026-12-06). Nothing is fetched here until
// licensed or first-party deals are available.
export function PublicDealsFeed() {
  return (
    <section className="grid gap-4">
      <EmptyState title="Curated deal feed is paused until licensed sources are available" action={{ href: "/search", label: "Search flights" }}>
        Until then, search current fares for your own dates and party.
      </EmptyState>
    </section>
  );
}
