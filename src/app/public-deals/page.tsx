"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { publisherPost } from "@/lib/search/published-lead";

type Lead = { title: string; url: string; published: number; categories: string[] };

function parseFeed(xml: string): Lead[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror") || !doc.querySelector("rss > channel")) {
    throw new Error("Unreadable feed");
  }
  const unique = new Map<string, Lead>();
  for (const item of doc.querySelectorAll("channel > item")) {
    const title = item.querySelector("title")?.textContent?.trim();
    let url: URL;
    try { url = new URL(item.querySelector("link")?.textContent?.trim() ?? ""); }
    catch { continue; }
    if (!title || url.protocol !== "https:" ||
        !["theflightdeal.com", "www.theflightdeal.com"].includes(url.hostname)) continue;
    const published = Date.parse(item.querySelector("pubDate")?.textContent ?? "");
    const categories = Array.from(item.querySelectorAll("category"), c => c.textContent ?? "");
    unique.set(url.href, { title, url: url.href, published, categories });
  }
  return [...unique.values()].sort((a, b) => (b.published || 0) - (a.published || 0));
}

export default function PublicDeals() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [nyc, setNyc] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/public-deals", { signal: controller.signal });
        if (!response.ok) throw new Error("Unavailable");
        const { xml } = await response.json();
        const parsed = parseFeed(xml);
        if (!controller.signal.aborted) setLeads(parsed);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, []);
  const visible = leads?.filter(lead => {
    const text = [lead.title, ...lead.categories].join(" ").toLowerCase();
    return text.includes(query.trim().toLowerCase()) &&
      (!nyc || /\b(new york|nyc|jfk|ewr|newark|laguardia|lga)\b/i.test(text));
  });
  return (
    <section className="mx-auto grid max-w-3xl gap-4">
      <h1 className="text-3xl font-bold">Public flight deals</h1>
      <p>Recent leads from The Flight Deal. Choose a trip to search current prices.</p>
      <label className="grid gap-1 font-medium">
        Search published deals
        <input type="search" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="City, airline, or mistake fare" className="rounded-lg border bg-transparent px-3 py-2" />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={nyc} onChange={e => setNyc(e.target.checked)} />
        NYC-area mentions
      </label>
      {failed ? <p role="status">The feed is unavailable. <a className="underline" href="https://www.theflightdeal.com/">Browse the publisher directly</a>.</p>
        : visible === undefined ? <p role="status">Loading published deals…</p>
        : <p role="status">{visible.length} matching posts</p>}
      <ul className="grid gap-3">
        {visible?.map(lead => (
          <li key={lead.url} className="grid gap-1 rounded-xl border border-zinc-300 p-4 dark:border-zinc-700">
            <a href={lead.url} className="font-semibold hover:underline">{lead.title}</a>
            <span className="text-sm">The Flight Deal · {Number.isFinite(lead.published)
              ? new Date(lead.published).toLocaleDateString() : "Date unavailable"} · Fare unverified</span>
            {publisherPost(lead.url) && (
              <Link href={`/search?${new URLSearchParams({ lead: lead.title, source: lead.url })}`} prefetch={false}
                aria-label={`Check this trip: ${lead.title}`}
                className="justify-self-start py-2 text-sm font-semibold text-accent-strong underline-offset-2 hover:underline dark:text-orange-300">
                Check this trip
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
