"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { publisherPost } from "@/lib/search/published-lead";
import { Badge, EmptyState, Notice, btn, fieldLabel, input } from "./ui";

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

export function PublicDealsFeed() {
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
    <section className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-[14rem] flex-1 gap-1">
          <span className={fieldLabel}>Search published deals</span>
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="City, airline, or mistake fare" className={input} />
        </label>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={nyc} onChange={e => setNyc(e.target.checked)} className="size-4 accent-accent" />
          NYC-area mentions
        </label>
      </div>
      {failed ? <Notice tone="warning">The feed is unavailable right now. <a className="underline" href="https://www.theflightdeal.com/">Browse the publisher directly</a>.</Notice>
        : visible === undefined ? <p role="status" className="text-sm text-muted">Loading published deals…</p>
        : <p role="status" className="text-sm text-muted">{visible.length} matching post{visible.length === 1 ? "" : "s"}</p>}
      {visible?.length === 0 && <EmptyState title="No posts match">Try another city or airline, or clear the NYC filter.</EmptyState>}
      <ul className="grid gap-3 md:grid-cols-2">
        {visible?.map(lead => (
          <li key={lead.url} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
              <Badge tone="amber" title="Published by a third party. Price and availability not checked.">Unverified lead</Badge>
              <span>The Flight Deal · {Number.isFinite(lead.published) ? new Date(lead.published).toLocaleDateString() : "Date unavailable"}</span>
            </div>
            <p className="font-semibold leading-snug">{lead.title}</p>
            <div className="mt-auto flex flex-wrap items-center gap-2">
              {publisherPost(lead.url) && (
                <Link href={`/search?${new URLSearchParams({ lead: lead.title, source: lead.url })}`} prefetch={false}
                  aria-label={`Check this trip: ${lead.title}`} className={btn.secondary}>
                  Check this trip
                </Link>
              )}
              <a href={lead.url} className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-medium text-muted hover:text-ink hover:underline">
                Read post <span aria-hidden>↗</span>
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
