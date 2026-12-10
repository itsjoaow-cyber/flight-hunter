import { createHealthHandler, headStatus } from "@/lib/health/respond";
import { providerStatus } from "@/lib/providers";
import { budgetFor, usageLedger } from "@/lib/usage/ledger";

// Evaluated per request so a probe sees the running instance's configuration, never a build-time snapshot.
export const dynamic = "force-dynamic";

// providerStatus() only checks whether credentials are present; it never contacts a provider.
const configuredProviders = () => providerStatus().filter((p) => p.configured).length;

const handle = createHealthHandler({
  env: process.env,
  configuredProviders,
  providerIds: providerStatus().map((p) => p.id),
  ledger: usageLedger,
  budgetFor,
});

export function GET(request: Request) {
  return handle(request);
}

export function HEAD() {
  return headStatus({ env: process.env, configuredProviders });
}
