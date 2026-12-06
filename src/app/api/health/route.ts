import { readiness } from "@/lib/health";
import { providerStatus } from "@/lib/providers";

// Evaluated per request so a probe sees the running instance's configuration, never a build-time snapshot.
export const dynamic = "force-dynamic";

export function GET() {
  const health = readiness(process.env, providerStatus().filter((p) => p.configured).length);
  return Response.json(health, { status: health.status === "unavailable" ? 503 : 200, headers: { "Cache-Control": "no-store" } });
}
