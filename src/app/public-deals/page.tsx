import type { Metadata } from "next";
import { PublicDealsFeed } from "@/components/public-deals-feed";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Deal feed" };

export default function PublicDealsPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Deal feed" subtitle="Recent fare posts from The Flight Deal. They are leads, not checked prices: open one to search current fares for your dates and party." />
      <PublicDealsFeed />
    </div>
  );
}