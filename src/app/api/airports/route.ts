import data from "@/data/airports.json";

// Static, prerendered at build: the picker downloads this once and searches locally,
// so typing never triggers network requests (and never a fare request).
export const dynamic = "force-static";

export function GET() {
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } });
}
