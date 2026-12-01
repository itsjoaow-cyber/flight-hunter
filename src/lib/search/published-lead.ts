import type { AirportIndex } from "@/lib/airports";

export function publisherPost(value: string | undefined): string | undefined {
  if (!value || value.length > 1024) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
        ["theflightdeal.com", "www.theflightdeal.com"].includes(url.hostname) &&
        /^\/\d{4}\/\d{2}\/\d{2}\/[a-z0-9-]+\/?$/i.test(url.pathname)) {
      return url.origin + url.pathname;
    }
  } catch {
    return undefined;
  }
}

export function publishedRoute(title: string, airports: AirportIndex) {
  // Use only the publisher's explicit route and price format.
  const route = /^[^:]+:\s*(.+?)\s+(?:–|—|-)\s+(.+?)\.?\s+(?=(?:US\$|CA\$|[$€£])\d)/u.exec(title.slice(0, 320));
  if (!route) return { origin: "", to: "" };
  const destination = route[2].replace(/\s*\(and vice versa\)\s*\.?$/i, "").trim();
  return {
    origin: airports.matchPublishedPlace(route[1].trim())?.code ?? "",
    to: airports.matchPublishedPlace(destination)?.code ?? "",
  };
}
