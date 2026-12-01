const feed = "https://www.theflightdeal.com/feed/";

export async function GET() {
  try {
    const response = await fetch(feed, {
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
      next: { revalidate: 900 },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Feed unavailable");
    const xml = await response.text();
    if (!/<rss[\s>]/i.test(xml)) throw new Error("Unexpected feed format");
    return Response.json({ xml }, {
      headers: { "Cache-Control": "public, max-age=300" },
    });
  } catch {
    return Response.json({ error: "Feed unavailable" }, { status: 503 });
  }
}
