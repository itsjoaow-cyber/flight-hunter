import type { Metadata } from "next";
import { PublicDealsFeed } from "@/components/public-deals-feed";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Deal feed" };

export default function PublicDealsPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Deal feed" subtitle="Exceptional fares from licensed and verified sources will appear here. In the meantime, use flight search for current fares." />
      <PublicDealsFeed />
    </div>
  );
}